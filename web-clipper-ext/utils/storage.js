/**
 * Общий модуль работы с chrome.storage для Web Clipper.
 * Clip: { id, type, text, title, url, createdAt, read }
 * type: 'quote' | 'page'
 */

const DEFAULT_SETTINGS = {
  badgeColor: '#1f1f1f',
  maxItems: 50,
  autoMarkRead: true
};

/**
 * @returns {Promise<Array>}
 */
export async function getClips() {
  const { clips = [] } = await chrome.storage.local.get({ clips: [] });
  return clips;
}

/**
 * @param {{ type: 'quote'|'page', text?: string, title?: string, url?: string }} data
 * @returns {Promise<{ added: boolean, reason?: string, clip?: object }>}
 */
export async function addClip(data) {
  const clips = await getClips();
  const settings = await getSettings();

  const text = data.text ?? '';
  const title = data.title ?? '';
  const url = data.url ?? '';

  const duplicate = clips.find(
    (clip) => clip.url === url && clip.text === text
  );
  if (duplicate) {
    return { added: false, reason: 'duplicate', clip: duplicate };
  }

  const newClip = {
    id: crypto.randomUUID(),
    type: data.type,
    text,
    title,
    url,
    createdAt: Date.now(),
    read: false
  };

  let next = [newClip, ...clips];
  const maxItems = Number(settings.maxItems) || DEFAULT_SETTINGS.maxItems;
  if (next.length > maxItems) {
    // Новые записи в начале — обрезаем самые старые с конца
    next = next.slice(0, maxItems);
  }

  await chrome.storage.local.set({ clips: next });
  return { added: true, clip: newClip };
}

/**
 * @param {string} id
 */
export async function removeClip(id) {
  const clips = await getClips();
  const next = clips.filter((clip) => clip.id !== id);
  await chrome.storage.local.set({ clips: next });
  return next;
}

/**
 * @param {string} id
 */
export async function toggleClipRead(id) {
  const clips = await getClips();
  const next = clips.map((clip) =>
    clip.id === id ? { ...clip, read: !clip.read } : clip
  );
  await chrome.storage.local.set({ clips: next });
  return next.find((clip) => clip.id === id) ?? null;
}

/**
 * Удаляет все прочитанные записи.
 */
export async function clearReadClips() {
  const clips = await getClips();
  const next = clips.filter((clip) => !clip.read);
  await chrome.storage.local.set({ clips: next });
  return next;
}

/**
 * @returns {Promise<{ badgeColor: string, maxItems: number, autoMarkRead: boolean }>}
 */
export async function getSettings() {
  const { settings } = await chrome.storage.sync.get({
    settings: { ...DEFAULT_SETTINGS }
  });
  return {
    ...DEFAULT_SETTINGS,
    ...settings
  };
}

/**
 * @param {Partial<{ badgeColor: string, maxItems: number, autoMarkRead: boolean }>} settings
 */
export async function saveSettings(settings) {
  const current = await getSettings();
  const next = {
    ...current,
    ...settings
  };
  await chrome.storage.sync.set({ settings: next });
  return next;
}

export { DEFAULT_SETTINGS };
