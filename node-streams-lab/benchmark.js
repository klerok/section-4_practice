// 1
const { once } = require("events");
const fs = require("fs");
const zlib = require("zlib");
const { pipeline } = require("stream/promises");

async function genLog() {
  const ws = fs.createWriteStream("tmp/big.log");
  const n = Math.random().toString(36).substring(2, 15);
  const TARGET = 50 * 1024 * 1024;
  let written = 0;

  while (written < TARGET) {
    const line = `${n} ${new Date().toISOString()} Здесь текст лога\n`;
    written += Buffer.byteLength(line);
    if (!ws.write(line)) {
      await once(ws, "drain");
    }
  }
  ws.end();
  await once(ws, "finish");
}

// 2
const getMemoryMb = () => (process.memoryUsage().rss / 1024 / 1024).toFixed(2);

async function compressBuffer(srcPath, destPath) {
  const memBefore = getMemoryMb();
  const t1 = performance.now();

  const buffer = await fs.promises.readFile(srcPath);
  const compressed = zlib.gzipSync(buffer);
  await fs.promises.writeFile(destPath, compressed);
  global.gc()

  const t2 = performance.now();
  const memAfter = getMemoryMb();

  console.log(
    `[buffer] время: ${(t2 - t1).toFixed(
      0
    )} мс, RSS до: ${memBefore} МБ, RSS после: ${memAfter} МБ`
  );
}

// 3
async function compressStream(srcPath, destPath) {
  global.gc()
  const memBefore = getMemoryMb();
  const t1 = performance.now();

  await pipeline(
    fs.createReadStream(srcPath),
    zlib.createGzip(),
    fs.createWriteStream(destPath)
  );

  const t2 = performance.now();
  const memAfter = getMemoryMb();

  console.log(
    `[stream] время: ${(t2 - t1).toFixed(
      0
    )} мс, RSS до: ${memBefore} МБ, RSS после: ${memAfter} МБ`
  );
}

async function run() {
  await fs.promises.mkdir("tmp", { recursive: true });

  await genLog();
  await compressStream("tmp/big.log", "tmp/big-stream.gz");
  await compressBuffer("tmp/big.log", "tmp/big-buffer.gz");

  const bufferSize = await fs.promises
    .stat("tmp/big-buffer.gz")
    .then((stat) => stat.size);
  const streamSize = await fs.promises
    .stat("tmp/big-stream.gz")
    .then((stat) => stat.size);
  console.log(`[buffer] размер: ${bufferSize} байт`);
  console.log(`[stream] размер: ${streamSize} байт`);
}

run().catch(console.error);
