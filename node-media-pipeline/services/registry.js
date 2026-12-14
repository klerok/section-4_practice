const fs = require("fs/promises");
const path = require("path");

const MANIFEST_PATH = path.join(__dirname, "..", "uploads", "manifest.json");

async function readManifest() {
  try {
    const raw = await fs.readFile(MANIFEST_PATH, "utf-8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

async function writeManifest(items) {
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(items, null), "utf-8");
}

async function addItem(item) {
  const items = await readManifest();
  items.unshift(item);
  await writeManifest(items);
  return item;
}

async function listItems() {
  return readManifest();
}

async function removeItem(id) {
  const items = await readManifest();
  const index = items.findIndex((i) => i.id === id);
  if (index === -1) return null;
  const [removed] = items.splice(index, 1);
  await writeManifest(items);
  return removed;
}

module.exports = { addItem, listItems, removeItem };
