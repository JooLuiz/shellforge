"use strict";

/**
 * Builds a double-quoted command line that runs tests/fixtures/shellEmitter.js with Node, for
 * shell steps with `shell: "cmd.exe"` on Windows and `shell: "/bin/sh"` elsewhere (the quoting
 * is valid in both).
 */

const path = require("node:path");

const EMITTER_PATH = path.join(__dirname, "shellEmitter.js");
const EMITTER_SHELL = process.platform === "win32" ? "cmd.exe" : "/bin/sh";

function emitterCommand(mode, ...args) {
  const quotedArgs = args.map((arg) => `"${String(arg)}"`);
  return [`"${process.execPath}"`, `"${EMITTER_PATH}"`, mode, ...quotedArgs].join(" ");
}

function emitterStep(mode, args = [], extra = {}) {
  return { command: emitterCommand(mode, ...args), shell: EMITTER_SHELL, ...extra };
}

module.exports = { emitterCommand, emitterStep };
