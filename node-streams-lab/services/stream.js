const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");

const MIME_TYPES = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
};

const CHUNK_SIZE = 1024 * 1024;

async function streamMedia(fullPath, req, res) {
  const stat = await fs.promises.stat(fullPath);
  if (!stat.isFile()) {
    const err = new Error("not a file");
    err.code = "ENOTFILE";
    throw err;
  }

  const fileSize = stat.size;
  const mime =
    MIME_TYPES[path.extname(fullPath).toLowerCase()] ||
    "application/octet-stream";
  const rangeHeader = req.headers.range;

  if (!rangeHeader) {
    res.writeHead(200, {
      "Content-Type": mime,
      "Content-Length": fileSize,
      "Accept-Ranges": "bytes",
    });
    try {
      await pipeline(fs.createReadStream(fullPath), res);
    } catch (error) {
      if (error.code !== "ERR_STREAM_PREMATURE_CLOSE") throw error;
    }
    return;
  }

  const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader);
  if (!match) {
    return res.status(416).set("Content-Range", `bytes */${fileSize}`).end();
  }

  const start = Number(match[1]);
  const requestedEnd = match[2] ? Number(match[2]) : start + CHUNK_SIZE - 1;
  const end = Math.min(requestedEnd, fileSize - 1);

  if (start >= fileSize || start > end) {
    return res.status(416).set("Content-Range", `bytes */${fileSize}`).end();
  }

  const contentLength = end - start + 1;

  res.writeHead(206, {
    "Content-Range": `bytes ${start}-${end}/${fileSize}`,
    "Accept-Ranges": "bytes",
    "Content-Length": contentLength,
    "Content-Type": mime,
  });

  try {
    await pipeline(fs.createReadStream(fullPath, { start, end }), res);
  } catch (e) {
    if (e.code !== "ERR_STREAM_PREMATURE_CLOSE") throw e;
  }
}

module.exports = { streamMedia };
