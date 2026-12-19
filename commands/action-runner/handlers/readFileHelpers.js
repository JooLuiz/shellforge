/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as
 * published by the Free Software Foundation, either version 3 of the
 * License, or (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 */

"use strict";

/**
 * Role: Low-level helpers for the readFile step: reading and decoding bytes, and registering secrets.
 * Not in this file: The step flow (readFileHandler.js) and the parsing rules (parseOutput.js).
 * Key dependencies: Node.js fs module, secretRegistry for masking.
 * See also: action-runner/handlers/readFileHandler.js, action-runner/secretRegistry.js
 */

const fs = require("node:fs");
const { registerSecret, registerSecretValue } = require("../secretRegistry");

// Only these mean "the file is not there"; any other error (access denied, a directory, a lock) fails the step.
const MISSING_FILE_CODES = new Set(["ENOENT", "ENOTDIR"]);

// These decode byte by byte, so a UTF-8 BOM would come out as "ï»¿" instead of U+FEFF.
const BYTE_DECODED_ENCODINGS = new Set(["latin1", "binary", "ascii"]);
const UTF8_BOM_BYTES = [0xef, 0xbb, 0xbf];

// Reads in one call, so there is no gap between an existence check and the read.
function readFileBufferOrNull(filePath) {
  try {
    return fs.readFileSync(filePath);
  } catch (error) {
    if (MISSING_FILE_CODES.has(error.code)) {
      return null;
    }

    throw new Error(`[Action Runner] readFile: cannot read ${filePath}: ${error.code ?? error.message}`, {
      cause: error,
    });
  }
}

function startsWithUtf8Bom(buffer) {
  return buffer.length >= UTF8_BOM_BYTES.length && UTF8_BOM_BYTES.every((byte, index) => buffer[index] === byte);
}

// utf8 and utf16le decode a BOM to U+FEFF, which parseOutput strips; byte decoders need it removed here.
function decodeFileBuffer(buffer, encoding) {
  const isByteDecoded = BYTE_DECODED_ENCODINGS.has(encoding.toLowerCase());
  const bytes = isByteDecoded && startsWithUtf8Bom(buffer) ? buffer.subarray(UTF8_BOM_BYTES.length) : buffer;
  return bytes.toString(encoding);
}

// Same rules as the shell handler: the whole content and its trimmed form are explicit secrets (4+ chars);
// parsed values (JSON fields, lines of a "lines" result) follow registerSecretValue's nested rules (8+ chars).
function registerFileSecret(content, parsed) {
  registerSecret(content);
  registerSecret(content.trim());

  registerSecretValue(parsed);
}

module.exports = {
  readFileBufferOrNull,
  decodeFileBuffer,
  registerFileSecret,
};
