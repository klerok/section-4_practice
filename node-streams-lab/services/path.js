const path = require("path");

function resolveSafePath(baseDir, filename) {
  if (typeof filename !== "string" || filename.length === 0) return null;
  if (path.basename(filename) !== filename) return null;

  const fullPath = path.resolve(baseDir, filename);
  const basePath = path.resolve(baseDir);
  if (!fullPath.startsWith(basePath + path.sep)) return null;
  return fullPath;
}

module.exports = { resolveSafePath };
