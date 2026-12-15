import { getSettings, saveSettings } from '../utils/storage.js';

const form = document.getElementById('settings-form');
const badgeColorInput = document.getElementById('badge-color');
const maxItemsInput = document.getElementById('max-items');
const autoMarkReadInput = document.getElementById('auto-mark-read');
const saveStatus = document.getElementById('save-status');

function showSaved() {
  saveStatus.hidden = false;
  saveStatus.textContent = 'Сохранено';
  setTimeout(() => {
    saveStatus.hidden = true;
  }, 1500);
}

async function loadForm() {
  const settings = await getSettings();
  badgeColorInput.value = settings.badgeColor || '#1f1f1f';
  maxItemsInput.value = String(settings.maxItems ?? 50);
  autoMarkReadInput.checked = Boolean(settings.autoMarkRead);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  let maxItems = Number(maxItemsInput.value);
  if (Number.isNaN(maxItems)) {
    maxItems = 50;
  }
  maxItems = Math.min(200, Math.max(10, Math.round(maxItems)));
  maxItemsInput.value = String(maxItems);

  await saveSettings({
    badgeColor: badgeColorInput.value,
    maxItems,
    autoMarkRead: autoMarkReadInput.checked
  });

  showSaved();
});

loadForm();
