/**
 * Page Lens — Content Script
 * Анализ DOM, Shadow DOM виджет, обработка команд от popup
 */

(function () {
  'use strict';

  const HOST_ID = 'page-lens-host';
  const HIGHLIGHT_HEADINGS_ATTR = 'data-page-lens-heading';
  const HIGHLIGHT_IMG_ATTR = 'data-page-lens-img';

  const state = {
    widgetVisible: true,
    collapsed: false,
    highlightHeadings: false,
    highlightImages: false,
    els: null
  };

  // ─── Часть 1: сбор статистики ───────────────────────────────────────────

  function collectPageStats() {
    const host = document.getElementById(HOST_ID);
    let wordCount = 0;

    if (document.body) {
      const clone = document.body.cloneNode(true);
      const widgetClone = clone.querySelector(`#${HOST_ID}`);
      if (widgetClone) widgetClone.remove();
      const text = (clone.innerText || '')
        .replace(/\s+/g, ' ')
        .trim();
      wordCount = text ? text.split(' ').filter(Boolean).length : 0;
    }

    const readingTimeMin = Math.max(1, Math.ceil(wordCount / 200));
    const headingsCount = document.querySelectorAll('h1, h2, h3').length;

    const links = Array.from(document.querySelectorAll('a[href]'));
    const linksCount = links.length;
    let externalLinksCount = 0;
    const pageHost = location.hostname;

    for (const a of links) {
      try {
        const url = new URL(a.href, location.href);
        if (url.hostname && url.hostname !== pageHost) {
          externalLinksCount += 1;
        }
      } catch {
        // невалидный href — пропускаем
      }
    }

    const images = Array.from(document.querySelectorAll('img'));
    const imagesWithoutAlt = images.filter((img) => {
      const alt = img.getAttribute('alt');
      return alt === null || alt.trim() === '';
    }).length;

    return {
      title: document.title,
      hostname: location.hostname,
      wordCount,
      readingTimeMin,
      headingsCount,
      linksCount,
      externalLinksCount,
      imagesWithoutAlt
    };
  }

  // ─── Подсветка элементов страницы ───────────────────────────────────────

  function clearHeadingHighlights() {
    document.querySelectorAll(`[${HIGHLIGHT_HEADINGS_ATTR}]`).forEach((el) => {
      el.style.outline = '';
      el.removeAttribute(HIGHLIGHT_HEADINGS_ATTR);
    });
  }

  function applyHeadingHighlights() {
    clearHeadingHighlights();
    document.querySelectorAll('h1, h2, h3').forEach((el) => {
      if (el.closest(`#${HOST_ID}`)) return;
      el.style.outline = '2px solid #2563eb';
      el.setAttribute(HIGHLIGHT_HEADINGS_ATTR, '1');
    });
  }

  function setHighlightHeadings(enabled) {
    state.highlightHeadings = Boolean(enabled);
    if (state.highlightHeadings) {
      applyHeadingHighlights();
    } else {
      clearHeadingHighlights();
    }
    syncWidgetControls();
  }

  function clearImageHighlights() {
    document.querySelectorAll(`[${HIGHLIGHT_IMG_ATTR}]`).forEach((el) => {
      el.style.outline = '';
      el.removeAttribute(HIGHLIGHT_IMG_ATTR);
    });
  }

  function applyImageHighlights() {
    clearImageHighlights();
    document.querySelectorAll('img').forEach((img) => {
      if (img.closest(`#${HOST_ID}`)) return;
      const alt = img.getAttribute('alt');
      if (alt === null || alt.trim() === '') {
        img.style.outline = '3px solid #dc2626';
        img.setAttribute(HIGHLIGHT_IMG_ATTR, '1');
      }
    });
  }

  function setHighlightImages(enabled) {
    state.highlightImages = Boolean(enabled);
    if (state.highlightImages) {
      applyImageHighlights();
    } else {
      clearImageHighlights();
    }
    syncWidgetControls();
  }

  // ─── Виджет Visibility ──────────────────────────────────────────────────

  function setWidgetVisible(visible) {
    state.widgetVisible = Boolean(visible);
    const host = document.getElementById(HOST_ID);
    if (host) {
      host.style.display = state.widgetVisible ? '' : 'none';
    }
  }

  function syncWidgetControls() {
    if (!state.els) return;
    state.els.toggleHeadings.checked = state.highlightHeadings;
    state.els.toggleImages.checked = state.highlightImages;
  }

  function updateStatsUI() {
    if (!state.els) return;
    const stats = collectPageStats();
    const { statsList } = state.els;

    while (statsList.firstChild) statsList.removeChild(statsList.firstChild);

    const rows = [
      ['Слова', String(stats.wordCount)],
      ['Чтение', `${stats.readingTimeMin} мин`],
      ['Заголовки H1–H3', String(stats.headingsCount)],
      ['Ссылки', String(stats.linksCount)],
      ['Внешние ссылки', String(stats.externalLinksCount)],
      ['Img без alt', String(stats.imagesWithoutAlt)]
    ];

    for (const [label, value] of rows) {
      const row = document.createElement('div');
      row.className = 'stat-row';

      const lab = document.createElement('span');
      lab.className = 'stat-label';
      lab.textContent = label;

      const val = document.createElement('span');
      val.className = 'stat-value';
      val.textContent = value;

      row.appendChild(lab);
      row.appendChild(val);
      statsList.appendChild(row);
    }
  }

  function setCollapsed(collapsed) {
    state.collapsed = Boolean(collapsed);
    if (!state.els) return;
    state.els.body.hidden = state.collapsed;
    state.els.collapseBtn.textContent = state.collapsed ? 'Развернуть' : 'Свернуть';
    state.els.panel.classList.toggle('is-collapsed', state.collapsed);
  }

  function setNoteStatus(text, isError = false) {
    if (!state.els) return;
    state.els.noteStatus.textContent = text;
    state.els.noteStatus.classList.toggle('is-error', isError);
  }

  async function loadDomainNote() {
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'GET_DOMAIN_NOTE',
        payload: { hostname: location.hostname }
      });
      if (response?.ok && state.els) {
        state.els.noteArea.value = response.note || '';
      }
    } catch (err) {
      setNoteStatus('Не удалось загрузить заметку', true);
    }
  }

  async function saveDomainNote() {
    if (!state.els) return;
    const text = state.els.noteArea.value;
    setNoteStatus('Сохранение…');
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'SAVE_DOMAIN_NOTE',
        payload: { hostname: location.hostname, text }
      });
      if (response?.ok) {
        setNoteStatus(text.trim() ? 'Сохранено' : 'Заметка удалена');
      } else {
        setNoteStatus(response?.error || 'Ошибка сохранения', true);
      }
    } catch (err) {
      setNoteStatus(err.message || 'Ошибка сохранения', true);
    }
  }

  // ─── Часть 2: Shadow DOM виджет ─────────────────────────────────────────

  function mountWidget() {
    if (document.getElementById(HOST_ID)) return;

    const host = document.createElement('div');
    host.id = HOST_ID;
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host {
        all: initial;
        position: fixed;
        right: 16px;
        bottom: 16px;
        z-index: 2147483647;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 13px;
        color: #1f1f1f;
        line-height: 1.4;
      }

      .panel {
        width: 280px;
        background: #ffffff;
        border: 1px solid #1f1f1f;
        border-radius: 8px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
        overflow: hidden;
      }

      .panel.is-collapsed {
        width: auto;
        min-width: 140px;
      }

      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 12px;
        background: #f5f5f5;
        border-bottom: 1px solid #e5e5e5;
      }

      .panel.is-collapsed .header {
        border-bottom: none;
      }

      .title {
        font-weight: 700;
        font-size: 13px;
        margin: 0;
      }

      .body {
        padding: 12px;
      }

      .section-title {
        font-weight: 600;
        font-size: 12px;
        margin: 0 0 8px;
        color: #444;
      }

      .stat-row {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        padding: 3px 0;
        border-bottom: 1px solid #f0f0f0;
      }

      .stat-label { color: #555; }
      .stat-value { font-weight: 600; }

      .toolbar {
        display: flex;
        gap: 6px;
        margin: 10px 0 14px;
      }

      .toggles {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-bottom: 14px;
      }

      .toggle {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        cursor: pointer;
        user-select: none;
      }

      .toggle input {
        margin-top: 2px;
      }

      textarea {
        width: 100%;
        box-sizing: border-box;
        min-height: 72px;
        resize: vertical;
        border: 1px solid #ccc;
        border-radius: 6px;
        padding: 8px;
        font: inherit;
        color: inherit;
        background: #fff;
      }

      .note-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 8px;
      }

      .status {
        font-size: 11px;
        color: #16a34a;
      }

      .status.is-error {
        color: #dc2626;
      }

      button {
        cursor: pointer;
        border: 1px solid #1f1f1f;
        background: #fff;
        color: #1f1f1f;
        border-radius: 6px;
        padding: 5px 10px;
        font: inherit;
        font-size: 12px;
        line-height: 1.2;
      }

      button:hover {
        background: #f0f0f0;
      }

      button.primary {
        background: #1f1f1f;
        color: #fff;
      }

      button.primary:hover {
        background: #333;
      }

      .domain {
        font-size: 11px;
        color: #666;
        word-break: break-all;
        margin-bottom: 6px;
      }
    `;

    const panel = document.createElement('div');
    panel.className = 'panel';

    const header = document.createElement('div');
    header.className = 'header';

    const title = document.createElement('p');
    title.className = 'title';
    title.textContent = 'Page Lens';

    const collapseBtn = document.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.textContent = 'Свернуть';

    header.appendChild(title);
    header.appendChild(collapseBtn);

    const body = document.createElement('div');
    body.className = 'body';

    const statsTitle = document.createElement('p');
    statsTitle.className = 'section-title';
    statsTitle.textContent = 'Статистика страницы';

    const statsList = document.createElement('div');
    statsList.className = 'stats';

    const toolbar = document.createElement('div');
    toolbar.className = 'toolbar';

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.textContent = 'Обновить';

    toolbar.appendChild(refreshBtn);

    const togglesTitle = document.createElement('p');
    togglesTitle.className = 'section-title';
    togglesTitle.textContent = 'Подсветка DOM';

    const toggles = document.createElement('div');
    toggles.className = 'toggles';

    const toggleHeadingsLabel = document.createElement('label');
    toggleHeadingsLabel.className = 'toggle';
    const toggleHeadings = document.createElement('input');
    toggleHeadings.type = 'checkbox';
    const toggleHeadingsText = document.createElement('span');
    toggleHeadingsText.textContent = 'Подсветить заголовки (H1–H3)';
    toggleHeadingsLabel.appendChild(toggleHeadings);
    toggleHeadingsLabel.appendChild(toggleHeadingsText);

    const toggleImagesLabel = document.createElement('label');
    toggleImagesLabel.className = 'toggle';
    const toggleImages = document.createElement('input');
    toggleImages.type = 'checkbox';
    const toggleImagesText = document.createElement('span');
    toggleImagesText.textContent = 'Показать img без alt';
    toggleImagesLabel.appendChild(toggleImages);
    toggleImagesLabel.appendChild(toggleImagesText);

    toggles.appendChild(toggleHeadingsLabel);
    toggles.appendChild(toggleImagesLabel);

    const noteTitle = document.createElement('p');
    noteTitle.className = 'section-title';
    noteTitle.textContent = 'Быстрая заметка';

    const domainLabel = document.createElement('div');
    domainLabel.className = 'domain';
    domainLabel.textContent = `Заметка для ${location.hostname}`;

    const noteArea = document.createElement('textarea');
    noteArea.placeholder = 'Личная заметка для этого домена…';

    const noteActions = document.createElement('div');
    noteActions.className = 'note-actions';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'primary';
    saveBtn.textContent = 'Сохранить';

    const noteStatus = document.createElement('span');
    noteStatus.className = 'status';

    noteActions.appendChild(saveBtn);
    noteActions.appendChild(noteStatus);

    body.appendChild(statsTitle);
    body.appendChild(statsList);
    body.appendChild(toolbar);
    body.appendChild(togglesTitle);
    body.appendChild(toggles);
    body.appendChild(noteTitle);
    body.appendChild(domainLabel);
    body.appendChild(noteArea);
    body.appendChild(noteActions);

    panel.appendChild(header);
    panel.appendChild(body);

    shadow.appendChild(style);
    shadow.appendChild(panel);

    state.els = {
      panel,
      body,
      collapseBtn,
      statsList,
      refreshBtn,
      toggleHeadings,
      toggleImages,
      noteArea,
      saveBtn,
      noteStatus
    };

    collapseBtn.addEventListener('click', () => {
      setCollapsed(!state.collapsed);
    });

    refreshBtn.addEventListener('click', () => {
      updateStatsUI();
      if (state.highlightHeadings) applyHeadingHighlights();
      if (state.highlightImages) applyImageHighlights();
    });

    toggleHeadings.addEventListener('change', () => {
      setHighlightHeadings(toggleHeadings.checked);
    });

    toggleImages.addEventListener('change', () => {
      setHighlightImages(toggleImages.checked);
    });

    saveBtn.addEventListener('click', () => {
      saveDomainNote();
    });

    updateStatsUI();
    loadDomainNote();
  }

  // ─── Часть 3: Message Passing ───────────────────────────────────────────

  function getRuntimeState() {
    return {
      widgetVisible: state.widgetVisible,
      collapsed: state.collapsed,
      highlightHeadings: state.highlightHeadings,
      highlightImages: state.highlightImages
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message?.type) return;

    if (message.type === 'GET_STATS') {
      try {
        const stats = collectPageStats();
        sendResponse({
          ok: true,
          stats,
          state: getRuntimeState()
        });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
      return;
    }

    if (message.type === 'TOGGLE_WIDGET') {
      const next =
        typeof message.payload?.visible === 'boolean'
          ? message.payload.visible
          : !state.widgetVisible;
      setWidgetVisible(next);
      sendResponse({ ok: true, state: getRuntimeState() });
      return;
    }

    if (message.type === 'SET_HIGHLIGHT') {
      const target = message.payload?.target;
      const enabled = Boolean(message.payload?.enabled);

      if (target === 'headings') {
        setHighlightHeadings(enabled);
      } else if (target === 'images') {
        setHighlightImages(enabled);
      } else {
        sendResponse({ ok: false, error: 'Неизвестный target' });
        return;
      }

      sendResponse({ ok: true, state: getRuntimeState() });
      return;
    }

    if (message.type === 'SYNC_NOTE') {
      if (state.els) {
        const hostname = message.payload?.hostname;
        if (!hostname || hostname === location.hostname) {
          state.els.noteArea.value = message.payload?.text || '';
          setNoteStatus(message.payload?.text ? 'Синхронизировано' : 'Заметка удалена');
        }
      }
      sendResponse({ ok: true });
      return;
    }
  });

  // ─── Старт ──────────────────────────────────────────────────────────────

  if (document.body) {
    mountWidget();
  } else {
    document.addEventListener('DOMContentLoaded', mountWidget, { once: true });
  }
})();
