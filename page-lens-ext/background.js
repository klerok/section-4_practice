/**
 * Page Lens — Service Worker
 * Хранение заметок по доменам в chrome.storage.local
 */

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message?.type) return;

  if (message.type === 'GET_DOMAIN_NOTE') {
    (async () => {
      try {
        const hostname = message.payload?.hostname;
        if (!hostname) {
          sendResponse({ ok: false, error: 'hostname не передан' });
          return;
        }
        const { domainNotes = {} } = await chrome.storage.local.get({ domainNotes: {} });
        sendResponse({ ok: true, note: domainNotes[hostname]?.text || '' });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === 'SAVE_DOMAIN_NOTE') {
    (async () => {
      try {
        const hostname = message.payload?.hostname;
        const text = (message.payload?.text ?? '').trim();
        if (!hostname) {
          sendResponse({ ok: false, error: 'hostname не передан' });
          return;
        }

        const { domainNotes = {} } = await chrome.storage.local.get({ domainNotes: {} });

        if (text === '') {
          delete domainNotes[hostname];
        } else {
          domainNotes[hostname] = {
            text,
            updatedAt: new Date().toISOString()
          };
        }

        await chrome.storage.local.set({ domainNotes });
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === 'GET_ALL_NOTES') {
    (async () => {
      try {
        const { domainNotes = {} } = await chrome.storage.local.get({ domainNotes: {} });
        const list = Object.entries(domainNotes)
          .map(([hostname, data]) => ({
            hostname,
            text: data.text || '',
            updatedAt: data.updatedAt || null
          }))
          .sort((a, b) => a.hostname.localeCompare(b.hostname));
        sendResponse({ ok: true, notes: list });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }
});
