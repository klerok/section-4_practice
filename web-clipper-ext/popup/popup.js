import {
  getClips,
  addClip,
  removeClip,
  toggleClipRead,
  clearReadClips,
  getSettings
} from '../utils/storage.js';

const SYSTEM_URL_RE = /^(chrome|edge|about|chrome-extension|devtools):/i;

const els = {
  saveTabBtn: document.getElementById('save-tab-btn'),
  status: document.getElementById('status'),
  searchInput: document.getElementById('search-input'),
  filters: document.querySelector('.filters'),
  list: document.getElementById('clips-list'),
  empty: document.getElementById('empty-state'),
  clearReadBtn: document.getElementById('clear-read-btn'),
  exportBtn: document.getElementById('export-btn'),
  optionsBtn: document.getElementById('options-btn')
};

let clips = [];
let settings = null;
let activeFilter = 'all';
let searchQuery = '';

function showStatus(message, isOk = false) {
  els.status.hidden = false;
  els.status.textContent = message;
  els.status.classList.toggle('is-ok', isOk);
}

function hideStatus() {
  els.status.hidden = true;
  els.status.textContent = '';
}

function formatDate(ts) {
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

function getHostname(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function getFilteredClips() {
  const q = searchQuery.trim().toLowerCase();

  return clips.filter((clip) => {
    if (activeFilter === 'unread' && clip.read) return false;
    if (activeFilter === 'quotes' && clip.type !== 'quote') return false;

    if (!q) return true;

    const haystack = [clip.text, clip.title, clip.url]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function createClipElement(clip) {
  const li = document.createElement('li');
  li.className = 'clip-item' + (clip.read ? ' is-read' : '');
  li.dataset.id = clip.id;

  const meta = document.createElement('div');
  meta.className = 'clip-meta';

  const typeBadge = document.createElement('span');
  typeBadge.className = 'type-badge ' + (clip.type === 'quote' ? 'quote' : 'page');
  typeBadge.textContent = clip.type === 'quote' ? 'Цитата' : 'Страница';

  const host = document.createElement('span');
  host.className = 'clip-host';
  host.textContent = getHostname(clip.url);

  const date = document.createElement('span');
  date.className = 'clip-date';
  date.textContent = formatDate(clip.createdAt);

  meta.append(typeBadge, host, date);

  const title = document.createElement('p');
  title.className = 'clip-title';
  title.textContent =
    clip.type === 'quote'
      ? clip.text || clip.title || 'Без текста'
      : clip.title || clip.url || 'Без заголовка';

  li.append(meta, title);

  if (clip.type === 'quote' && clip.title) {
    const sourceTitle = document.createElement('p');
    sourceTitle.className = 'clip-text';
    sourceTitle.textContent = clip.title;
    li.append(sourceTitle);
  }

  if (clip.url) {
    const link = document.createElement('a');
    link.className = 'clip-link';
    link.href = clip.url;
    link.textContent = clip.url;
    link.dataset.action = 'open';
    link.dataset.id = clip.id;
    li.append(link);
  }

  const actions = document.createElement('div');
  actions.className = 'clip-actions';

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'btn btn-ghost';
  toggleBtn.dataset.action = 'toggle-read';
  toggleBtn.dataset.id = clip.id;
  toggleBtn.textContent = clip.read ? 'Не прочитано' : 'Прочитано';

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn btn-ghost';
  copyBtn.dataset.action = 'copy';
  copyBtn.dataset.id = clip.id;
  copyBtn.textContent = 'Копировать';

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'btn btn-ghost btn-danger';
  deleteBtn.dataset.action = 'delete';
  deleteBtn.dataset.id = clip.id;
  deleteBtn.textContent = 'Удалить';

  actions.append(toggleBtn, copyBtn, deleteBtn);
  li.append(actions);

  return li;
}

function render() {
  const filtered = getFilteredClips();
  els.list.replaceChildren();

  if (filtered.length === 0) {
    els.empty.hidden = false;
    els.empty.textContent = clips.length === 0
      ? 'Записей пока нет'
      : 'Ничего не найдено';
    return;
  }

  els.empty.hidden = true;
  const fragment = document.createDocumentFragment();
  for (const clip of filtered) {
    fragment.append(createClipElement(clip));
  }
  els.list.append(fragment);
}

async function refresh() {
  [clips, settings] = await Promise.all([getClips(), getSettings()]);
  render();
}

async function saveCurrentTab() {
  hideStatus();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab?.url || SYSTEM_URL_RE.test(tab.url)) {
    showStatus('Системные страницы (chrome://, edge:// и т.п.) сохранить нельзя.');
    return;
  }

  const result = await addClip({
    type: 'page',
    text: '',
    title: tab.title || tab.url,
    url: tab.url
  });

  if (!result.added && result.reason === 'duplicate') {
    showStatus('Эта страница уже сохранена.');
    return;
  }

  showStatus('Вкладка сохранена.', true);
  await refresh();
}

async function openClip(id) {
  const clip = clips.find((item) => item.id === id);
  if (!clip?.url) return;

  await chrome.tabs.create({ url: clip.url });

  if (settings?.autoMarkRead && !clip.read) {
    await toggleClipRead(id);
    await refresh();
  }
}

async function copyClip(id) {
  const clip = clips.find((item) => item.id === id);
  if (!clip) return;

  const payload =
    clip.type === 'quote'
      ? clip.text || clip.url || ''
      : clip.url || clip.title || '';

  try {
    await navigator.clipboard.writeText(payload);
    showStatus('Скопировано в буфер обмена.', true);
  } catch {
    showStatus('Не удалось скопировать в буфер обмена.');
  }
}

els.saveTabBtn.addEventListener('click', () => {
  saveCurrentTab();
});

els.searchInput.addEventListener('input', () => {
  searchQuery = els.searchInput.value;
  render();
});

els.filters.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-filter]');
  if (!btn) return;

  activeFilter = btn.dataset.filter;
  for (const item of els.filters.querySelectorAll('.filter-btn')) {
    item.classList.toggle('is-active', item === btn);
  }
  render();
});

els.list.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;

  event.preventDefault();
  const { action, id } = target.dataset;
  if (!id) return;

  if (action === 'open') {
    await openClip(id);
    return;
  }

  if (action === 'toggle-read') {
    await toggleClipRead(id);
    await refresh();
    return;
  }

  if (action === 'copy') {
    await copyClip(id);
    return;
  }

  if (action === 'delete') {
    await removeClip(id);
    await refresh();
  }
});

els.clearReadBtn.addEventListener('click', async () => {
  await clearReadClips();
  showStatus('Прочитанные записи удалены.', true);
  await refresh();
});

els.exportBtn.addEventListener('click', async () => {
  const data = await getClips();
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'web-clipper-export.json';
  a.click();
  URL.revokeObjectURL(url);
  showStatus('Экспорт готов.', true);
});

els.optionsBtn.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.clips) {
    clips = changes.clips.newValue || [];
    render();
  }
  if (areaName === 'sync' && changes.settings) {
    settings = { ...settings, ...(changes.settings.newValue || {}) };
  }
});

refresh();
