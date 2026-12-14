const sharp = require("sharp");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs/promises");
const { detectImageFormat } = require("../utils/magicBytes");

const UPLOADS_DIR = path.join(__dirname, "../uploads");

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function generateWatermark(text, wight, height) {
  const t = escapeXml(String(text).slice(0, 30));
  const sw = Math.min(wight, 400);
  const sh = Math.min(height, 48);
  return Buffer.from(
    `
    <svg width="${sw}" height="${sh}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${sw}" height="${sh}" rx="6" fill="rgba(0,0,0,0.45)"/>
      <text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle"
            font-family="Arial" font-size="18" fill="rgba(255,255,255,0.9)">${t}</text>
    </svg>
    `
  );
}

async function processImage(buffer, { watermarkText = "", quality = 80 } = {}) {
  const format = detectImageFormat(buffer);
  const originalSize = buffer.length;
  quality = Math.min(95, Math.max(30, Number(quality) || 80));

  const id = crypto.randomUUID();
  const thumbPath = path.join(UPLOADS_DIR, `${id}-thumb.webp`);
  const fullPath = path.join(UPLOADS_DIR, `${id}-full.webp`);

  try {
    await sharp(buffer).rotate().metadata();
  } catch {
    const error = new Error("Поврежденное изображение");
    error.code = "INVALID_IMAGE";
    throw error;
  }

  await sharp(buffer)
    .rotate()
    .resize(300, 300, { fit: "cover" })
    .webp({ quality: 75 })
    .toFile(thumbPath);

  const { data, info } = await sharp(buffer)
    .rotate()
    .resize({ width: 1200, withoutEnlargement: true })
    .toBuffer({ resolveWithObject: true });

  let img = sharp(data);
  const text = String(watermarkText).trim();
  if (text) {
    img = img.composite([
      {
        input: generateWatermark(text, info.width, info.height),
      },
    ]);
  }

  await img.webp({ quality }).toFile(fullPath);
  const finalSize = (await fs.stat(fullPath)).size;

  return {
    id,
    format,
    originalSize,
    finalSize,
    compressionPercent: Math.round((1 - finalSize / originalSize) * 100),
    width: info.width,
    height: info.height,
    thumbUrl: `/uploads/${id}-thumb.webp`,
    fullUrl: `/uploads/${id}-full.webp`,
  };
}

module.exports = { processImage };
