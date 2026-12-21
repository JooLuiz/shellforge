"use strict";

/**
 * Builds a cmd.exe command line that runs tests/fixtures/shellEmitter.js with Node,
 * for shell steps with `shell: "cmd.exe"`.
 */

const path = require("node:path");

const EMITTER_PATH = path.join(__dirname, "shellEmitter.js");

function emitterCommand(mode, ...args) {
  const quotedArgs = args.map((arg) => `"${String(arg)}"`);
  return [`"${process.execPath}"`, `"${EMITTER_PATH}"`, mode, ...quotedArgs].join(" ");
}

function emitterStep(mode, args = [], extra = {}) {
  return { command: emitterCommand(mode, ...args), shell: "cmd.exe", ...extra };
}

module.exports = { emitterCommand, emitterStep };
