/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Turns chunks of decoded process output into whole lines for shell liveOutput.
 * Lines are passed on whole, so a secret split across two chunks is still masked by the logger;
 * a very long line is cut only where no registered secret (or surrogate pair) would be split, and
 * not at all while a secret longer than maxSecretLength is registered.
 * Not in this file: Reading the process (shellProcess.js), printing lines (shellHandler.js) and
 * choosing the cut (secretSafeCut.js).
 * Key dependencies: secretRegistry.getRegisteredSecrets, secretSafeCut.findSafeCut.
 * See also: action-runner/handlers/shellProcess.js
 */

// Used through the module object (not destructured) so tests can replace it.
const secretRegistry = require("../secretRegistry");
const { findSafeCut } = require("../secretSafeCut");

const DEFAULT_MAX_LINE_LENGTH = 64 * 1024;
// While a longer secret is registered (e.g. a large file read with secret: true), long lines are
// not cut at all, so that secret is never split and is still masked whole.
const DEFAULT_MAX_SECRET_LENGTH = 64 * 1024;
const LINE_BREAK_PATTERN = /\r\n|\r|\n/g;

/**
 * Returns { push(text), flush(), pending() }. "\n", "\r\n" and a bare "\r" (a progress update) all end a
 * line; empty lines are skipped. Text that reaches `maxLineLength` characters without a line
 * break is passed on in pieces, and `flush()` passes on the unfinished last line.
 */
function createLineSplitter(
  onLine,
  { maxLineLength = DEFAULT_MAX_LINE_LENGTH, maxSecretLength = DEFAULT_MAX_SECRET_LENGTH } = {}
) {
  // The unfinished line, kept as parts so a long one isn't copied or rescanned on every chunk.
  // It never holds a line break: each chunk is scanned on its own before it is kept.
  let parts = [];
  let pendingLength = 0;
  // One pattern per splitter: a global RegExp keeps its position in lastIndex.
  const lineBreak = new RegExp(LINE_BREAK_PATTERN);
  // The last chunk ended with "\r": a "\n" starting the next chunk belongs to that line break.
  let endedWithCr = false;

  const emit = (line) => {
    if (line.length > 0) {
      onLine(line);
    }
  };

  const keepPending = (text) => {
    if (text.length > 0) {
      parts.push(text);
      pendingLength += text.length;
    }
  };

  const takePending = () => {
    const text = parts.length === 1 ? parts[0] : parts.join("");
    parts = [];
    pendingLength = 0;
    return text;
  };

  // Walks the new chunk once: its first line completes the unfinished one, and the text after
  // its last line break becomes the new unfinished line.
  const emitCompleteLines = (incoming) => {
    let lineStart = 0;
    let match;

    lineBreak.lastIndex = 0;
    while ((match = lineBreak.exec(incoming)) !== null) {
      const head = incoming.slice(lineStart, match.index);
      emit(parts.length > 0 ? takePending() + head : head);
      lineStart = match.index + match[0].length;
    }

    keepPending(lineStart > 0 ? incoming.slice(lineStart) : incoming);
  };

  // Waits until a secret starting before the cut is fully buffered, then cuts where none is split.
  const emitLongPieces = () => {
    const registered = secretRegistry.getRegisteredSecrets();
    const secrets = registered.filter((secret) => secret.length <= maxSecretLength);
    // A longer secret could be split by any cut: keep the whole line until its line break or flush.
    if (secrets.length < registered.length) {
      return;
    }
    const lookahead = secrets.length > 0 ? secrets[0].length : 0;
    if (pendingLength < maxLineLength + lookahead) {
      return;
    }

    let pending = takePending();
    while (pending.length >= maxLineLength + lookahead) {
      const cut = findSafeCut(pending, maxLineLength, secrets);
      if (cut === -1) {
        break;
      }
      emit(pending.slice(0, cut));
      pending = pending.slice(cut);
    }
    keepPending(pending);
  };

  return {
    push(text) {
      let incoming = text;

      if (endedWithCr && incoming.startsWith("\n")) {
        incoming = incoming.slice(1);
      }
      endedWithCr = incoming.endsWith("\r");

      emitCompleteLines(incoming);
      emitLongPieces();
    },
    flush() {
      endedWithCr = false;
      emit(takePending());
    },
    /** The unfinished last line not passed on yet (it stays kept). */
    pending() {
      return parts.join("");
    },
  };
}

module.exports = {
  DEFAULT_MAX_LINE_LENGTH,
  createLineSplitter,
};
