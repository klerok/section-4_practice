import { addClip, getClips, getSettings } from './utils/storage.js';

const SYSTEM_URL_RE = /^(chrome|edge|about|chrome-extension|devtools):/i;

/** Пока true — onChanged не перетирает краткий flash на бейдже */
let badgeFlashUntil = 0;

/**
 * Обновляет бейдж иконки: число непрочитанных записей.
 */
async function updateBadge() {
  if (Date.now() < badgeFlashUntil) {
    return;
  }

  const [clips, settings] = await Promise.all([getClips(), getSettings()]);
  const unread = clips.filter((clip) => !clip.read).length;

  let text = '';
  if (unread > 99) {
    text = '99+';
  } else if (unread > 0) {
    text = String(unread);
  }

  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({
    color: settings.badgeColor || '#1f1f1f'
  });
}

/**
 * Краткая визуальная обратная связь на бейдже.
 * @param {string} text
 * @param {string} color
 */
async function flashBadge(text, color = '#2e7d32') {
  badgeFlashUntil = Date.now() + 850;
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color });
  setTimeout(() => {
    badgeFlashUntil = 0;
    updateBadge();
  }, 800);
}

function isSystemUrl(url) {
  return !url || SYSTEM_URL_RE.test(url);
}

async function savePageFromTab(tab) {
  if (!tab || isSystemUrl(tab.url)) {
    await flashBadge('ERR', '#c62828');
    return { added: false, reason: 'system' };
  }

  const result = await addClip({
    type: 'page',
    text: '',
    title: tab.title || tab.url,
    url: tab.url
  });

  if (result.added) {
    await flashBadge('OK');
  } else if (result.reason === 'duplicate') {
    await flashBadge('DUP', '#f9a825');
  }

  return result;
}

function registerContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'save-selection',
      title: 'Сохранить цитату в Web Clipper',
      contexts: ['selection']
    });
    chrome.contextMenus.create({
      id: 'save-page',
      title: 'Сохранить страницу в Web Clipper',
      contexts: ['page']
    });
  });
}

// --- Слушатели строго на верхнем уровне ---

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenus();
  updateBadge();
});

chrome.runtime.onStartup.addListener(() => {
  updateBadge();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'save-selection' && info.selectionText) {
    const result = await addClip({
      type: 'quote',
      text: info.selectionText.trim(),
      title: tab?.title || '',
      url: tab?.url || info.pageUrl || ''
    });

    if (result.added) {
      await flashBadge('OK');
    } else if (result.reason === 'duplicate') {
      await flashBadge('DUP', '#f9a825');
    }
    return;
  }

  if (info.menuItemId === 'save-page') {
    await savePageFromTab(tab);
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'save-current-tab') {
    return;
  }

  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });
  await savePageFromTab(tab);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  const clipsChanged = areaName === 'local' && changes.clips;
  const settingsChanged = areaName === 'sync' && changes.settings;
  if (clipsChanged || settingsChanged) {
    updateBadge();
  }
});
