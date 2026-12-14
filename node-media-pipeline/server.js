const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const fsPromises = require("fs/promises");
const { detectImageFormat } = require("./utils/magicBytes");
const { processImage } = require("./services/mediaService");
const { addItem, listItems, removeItem } = require("./services/registry");

const app = express();
const UPLOADS_DIR = path.join(__dirname, "uploads");

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },
});

app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(UPLOADS_DIR));

app.post("/api/images", upload.single("image"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "Файл не передан" });
  }

  const format = detectImageFormat(req.file.buffer);
  if (!format) {
    return res.status(400).json({
      error: "Файл не является допустимым изображением",
    });
  }

  try {
    const result = await processImage(req.file.buffer, {
      watermarkText: req.body?.watermark || "",
      quality: req.body?.quality ? Number(req.body.quality) : 80,
    });

    const saved = await addItem({
      ...result,
      createdAt: new Date().toISOString(),
    });

    res.status(201).json(saved);
  } catch (err) {
    if (err.code === "INVALID_IMAGE") {
      return res.status(400).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: "Ошибка обработки изображения" });
  }
});

app.get("/api/images", async (req, res) => {
  try {
    const items = await listItems();
    res.json(items);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Не удалось прочитать реестр" });
  }
});

app.delete("/api/images/:id", async (req, res) => {
  try {
    const removed = await removeItem(req.params.id);
    if (!removed) {
      return res.status(404).json({ error: "Изображение не найдено" });
    }

    const thumbPath = path.join(UPLOADS_DIR, `${removed.id}-thumb.webp`);
    const fullPath = path.join(UPLOADS_DIR, `${removed.id}-full.webp`);

    await Promise.allSettled([
      fsPromises.unlink(thumbPath),
      fsPromises.unlink(fullPath),
    ]);

    res.status(200).json({ ok: true, id: removed.id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Ошибка удаления" });
  }
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ error: "Файл превышает 5 МБ" });
    }
    return res.status(400).json({ error: "Ошибка загрузки: " + err.code });
  }
  console.error(err);
  res.status(500).json({ error: "Внутренняя ошибка сервера" });
});

app.listen(3000, () => {
  console.log("Сервер запущен: http://localhost:3000");
});
