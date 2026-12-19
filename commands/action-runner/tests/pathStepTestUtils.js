"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

/** Creates a fresh temp folder, runs `body(root)` and always removes the folder afterwards. */
async function withTempDir(body) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "action-runner-paths-"));
  try {
    return await body(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

/** Writes `files` ({ "a/b.txt": "content" }) under `root`, creating folders as needed. */
function writeTree(root, files) {
  for (const [relativePath, content] of Object.entries(files)) {
    const filePath = path.join(root, relativePath);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, "utf8");
  }
}

function collectLogs() {
  const lines = [];
  const logInfo = (message) => lines.push(message);
  return { lines, logInfo };
}

module.exports = {
  withTempDir,
  writeTree,
  collectLogs,
};
