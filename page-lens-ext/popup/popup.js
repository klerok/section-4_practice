/**
 * Page Lens — Popup
 * Пульт управления: статистика, подсветка, список заметок
 */

const pageMeta = document.getElementById('page-meta');
const statusEl = document.getElementById('status');
const statsEl = document.getElementById('stats');
const controlsSection = document.getElementById('controls-section');
const btnToggleWidget = document.getElementById('btn-toggle-widget');
const btnHighlightHeadings = document.getElementById('btn-highlight-headings');
const btnHighlightImages = document.getElementById('btn-highlight-images');
const notesList = document.getElementById('notes-list');
const notesEmpty = document.getElementById('notes-empty');

let activeTabId = null;
let currentHostname = null;
let uiState = {
  widgetVisible: true,
  highlightHeadings: false,
  highlightImages: false
};

async function sendToActiveTab(message) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error('Активная вкладка не найдена');
  activeTabId = tab.id;
  return await chrome.tabs.sendMessage(tab.id, message);
}

function setUnavailable(reason) {
  statusEl.hidden = false;
  statusEl.textContent = reason;
  statsEl.hidden = true;
  controlsSection.hidden = true;
  pageMeta.textContent = 'Инспектор недоступен';
}

function renderStats(stats) {
  statsEl.hidden = false;
  statusEl.hidden = true;
  while (statsEl.firstChild) statsEl.removeChild(statsEl.firstChild);

  const rows = [
    ['Заголовок', stats.title || '—'],
    ['Домен', stats.hostname || '—'],
    ['Слова', String(stats.wordCount ?? 0)],
    ['Время чтения', `${stats.readingTimeMin ?? 1} мин`],
    ['Заголовки H1–H3', String(stats.headingsCount ?? 0)],
    ['Ссылки', String(stats.linksCount ?? 0)],
    ['Внешние ссылки', String(stats.externalLinksCount ?? 0)],
    ['Img без alt', String(stats.imagesWithoutAlt ?? 0)]
  ];

  for (const [label, value] of rows) {
    const row = document.createElement('div');
    row.className = 'stat-row';

    const lab = document.createElement('span');
    lab.textContent = label;

    const val = document.createElement('span');
    val.className = 'stat-value';
    val.textContent = value;

    row.appendChild(lab);
    row.appendChild(val);
    statsEl.appendChild(row);
  }

  pageMeta.textContent = stats.hostname
    ? `${stats.hostname} — ${stats.title || 'без заголовка'}`
    : 'Статистика получена';
}

function syncControlButtons() {
  btnToggleWidget.textContent = uiState.widgetVisible
    ? 'Скрыть виджет на странице'
    : 'Показать виджет на странице';

  btnHighlightHeadings.dataset.active = String(uiState.highlightHeadings);
  btnHighlightHeadings.textContent = uiState.highlightHeadings
    ? 'Снять подсветку заголовков'
    : 'Подсветить заголовки';

  btnHighlightImages.dataset.active = String(uiState.highlightImages);
  btnHighlightImages.textContent = uiState.highlightImages
    ? 'Снять подсветку img без alt'
    : 'Подсветить img без alt';
}

function applyStateFromContent(state) {
  if (!state) return;
  uiState = {
    widgetVisible: state.widgetVisible !== false,
    highlightHeadings: Boolean(state.highlightHeadings),
    highlightImages: Boolean(state.highlightImages)
  };
  syncControlButtons();
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

async function deleteNote(hostname) {
  await chrome.runtime.sendMessage({
    type: 'SAVE_DOMAIN_NOTE',
    payload: { hostname, text: '' }
  });

  if (activeTabId != null) {
    try {
      await chrome.tabs.sendMessage(activeTabId, {
        type: 'SYNC_NOTE',
        payload: { hostname, text: '' }
      });
    } catch {
      // вкладка могла быть системной / без content script
    }
  }

  await loadNotes();
}

function renderNotes(notes) {
  while (notesList.firstChild) notesList.removeChild(notesList.firstChild);

  if (!notes?.length) {
    notesEmpty.hidden = false;
    return;
  }

  notesEmpty.hidden = true;

  for (const note of notes) {
    const li = document.createElement('li');
    li.className = 'note-item';

    const link = document.createElement('a');
    link.className = 'note-host';
    link.href = `https://${note.hostname}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = note.hostname;

    const text = document.createElement('p');
    text.className = 'note-text';
    text.textContent = note.text || '';

    const meta = document.createElement('p');
    meta.className = 'note-meta';
    meta.textContent = note.updatedAt
      ? `Обновлено: ${formatDate(note.updatedAt)}`
      : '';

    const actions = document.createElement('div');
    actions.className = 'note-actions';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.textContent = 'Открыть';
    openBtn.addEventListener('click', () => {
      chrome.tabs.create({ url: `https://${note.hostname}` });
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'danger';
    delBtn.textContent = 'Удалить';
    delBtn.addEventListener('click', () => {
      deleteNote(note.hostname);
    });

    actions.appendChild(openBtn);
    actions.appendChild(delBtn);

    li.appendChild(link);
    li.appendChild(text);
    if (meta.textContent) li.appendChild(meta);
    li.appendChild(actions);
    notesList.appendChild(li);
  }
}

async function loadNotes() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_ALL_NOTES' });
    if (response?.ok) {
      renderNotes(response.notes || []);
    } else {
      notesEmpty.hidden = false;
      notesEmpty.textContent = response?.error || 'Не удалось загрузить заметки';
    }
  } catch (err) {
    notesEmpty.hidden = false;
    notesEmpty.textContent = err.message || 'Не удалось загрузить заметки';
  }
}

async function loadStats() {
  try {
    const response = await sendToActiveTab({ type: 'GET_STATS' });
    if (!response?.ok) {
      setUnavailable(response?.error || 'На этой странице инспектор недоступен');
      return;
    }

    currentHostname = response.stats?.hostname || null;
    controlsSection.hidden = false;
    renderStats(response.stats);
    applyStateFromContent(response.state);
  } catch {
    setUnavailable('На этой странице инспектор недоступен');
  }
}

btnToggleWidget.addEventListener('click', async () => {
  try {
    const response = await sendToActiveTab({
      type: 'TOGGLE_WIDGET',
      payload: { visible: !uiState.widgetVisible }
    });
    if (response?.ok) applyStateFromContent(response.state);
  } catch {
    setUnavailable('На этой странице инспектор недоступен');
  }
});

btnHighlightHeadings.addEventListener('click', async () => {
  try {
    const response = await sendToActiveTab({
      type: 'SET_HIGHLIGHT',
      payload: { target: 'headings', enabled: !uiState.highlightHeadings }
    });
    if (response?.ok) applyStateFromContent(response.state);
  } catch {
    setUnavailable('На этой странице инспектор недоступен');
  }
});

btnHighlightImages.addEventListener('click', async () => {
  try {
    const response = await sendToActiveTab({
      type: 'SET_HIGHLIGHT',
      payload: { target: 'images', enabled: !uiState.highlightImages }
    });
    if (response?.ok) applyStateFromContent(response.state);
  } catch {
    setUnavailable('На этой странице инспектор недоступен');
  }
});

loadStats();
loadNotes();
