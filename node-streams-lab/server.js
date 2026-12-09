const express = require("express");
const path = require("path");
const { resolveSafePath } = require("./services/path");
const { streamMedia } = require("./services/stream");
const { listDirFiles, buildZipArchive } = require("./services/archive");

const app = express();
const MEDIA_DIR = path.join(__dirname, "media");
const FILES_DIR = path.join(__dirname, "files");

app.use(express.static(path.join(__dirname, "public")));

app.get("/api/media", async (req, res) => {
  try {
    res.json(await listDirFiles(MEDIA_DIR));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Ошибка при получении списка медиа" });
  }
});

app.get("/api/files", async (req, res) => {
  try {
    res.json(await listDirFiles(FILES_DIR));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Ошибка при получении списка файлов" });
  }
});

app.get("/api/stream/:filename", async (req, res) => {
  try {
    const fullPath = resolveSafePath(MEDIA_DIR, req.params.filename);
    if (!fullPath) {
      return res.status(400).json({ error: "Некорректное имя файла" });
    }
    await streamMedia(fullPath, req, res);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTFILE") {
      return res.status(404).json({ error: "Файл не найден" });
    }
    console.error(error);
    if (!res.headersSent) res.status(500).json({ error: "Ошибка стриминга" });
  }
});

app.get("/api/archive", async (req, res) => {
  try {
    let files = req.query.files;
    if (!files) return res.status(400).json({ error: "Список файлов пуст" });
    if (!Array.isArray(files)) files = [files];
    if (files.length === 0) {
      return res.status(400).json({ error: "Список файлов пуст" });
    }

    const resolved = [];
    for (const name of files) {
      const fullPath = resolveSafePath(FILES_DIR, name);
      if (!fullPath) {
        return res.status(400).json({ error: `Недопустимое имя: ${name}` });
      }
      resolved.push({ name: path.basename(name), fullPath });
    }

    const fs = require("fs");
    for (const f of resolved) {
      const st = await fs.promises.stat(f.fullPath);
      if (!st.isFile()) {
        return res.status(404).json({ error: `Не найден: ${f.name}` });
      }
    }
    
    await buildZipArchive(resolved, res);
  } catch (err) {
    if (err.code === "ENOENT") {
      return res.status(404).json({ error: "Файл не найден" });
    }
    console.error(err);
    if (!res.headersSent) res.status(500).json({ error: "Ошибка архивации" });
  }
});

app.listen(3000, () => console.log(`Сервер запущен: http://localhost:3000`));
