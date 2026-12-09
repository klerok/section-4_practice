const fs = require("fs");
const path = require("path");
const archiver = require("archiver");

async function listDirFiles(dir) {
  await fs.promises.mkdir(dir, { recursive: true });
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });
  const result = [];
  for (const e of entries) {
    if (!e.isFile()) continue;
    const stats = await fs.promises.stat(path.join(dir, e.name));
    result.push({
      name: e.name,
      size: stats.size,
    });
  }
  return result;
}

function buildZipArchive(files, res) {
  return new Promise((resolve, reject) => {
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="bundle.zip"');

    const archive = archiver("zip", { zlib: { level: 9 } });
    let finalized = false;

    archive.on("error", (err) => {
      if (!res.headersSent) {
        res.status(500).json({ error: "Ошибка при создании архива" });
      } else {
        res.end();
      }
      reject(err);
    });

    res.on("close", () => {
      if (!finalized) archive.abort();
    });

    archive.pipe(res);

    const names = files.map((f) => f.name);
    const manifest =
      `Собран: ${new Date().toISOString()}\n` +
      `Файлы:\n` +
      names.map((n) => `- ${n}`).join("\n") +
      "\n";
    archive.append(manifest, { name: "manifest.txt" });

    for (const f of files) {
      archive.file(f.fullPath, { name: f.name });
    }

    archive.finalize().then(() => {
      finalized = true;
      resolve();
    }, reject);
  });
}

module.exports = { listDirFiles, buildZipArchive };
