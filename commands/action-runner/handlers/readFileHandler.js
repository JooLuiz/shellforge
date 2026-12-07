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
 * Role: Reads a file into the runtime context as text, JSON or a list of lines.
 * Not in this file: Writing files (writeFileHandler.js) and the parsing rules (parseOutput.js).
 * Key dependencies: Node.js path module, readFileHelpers for reading, decoding and secret masking.
 * See also: action-runner/handlers/writeFileHandler.js, action-runner/parseOutput.js
 */

const path = require("node:path");
const { parseOutput } = require("../parseOutput");
const { readFileBufferOrNull, decodeFileBuffer, registerFileSecret } = require("./readFileHelpers");

const DEFAULT_FORMAT = "text";
const DEFAULT_ENCODING = "utf8";

function resolveFormat(step) {
  return typeof step.format === "string" && step.format.length > 0 ? step.format : DEFAULT_FORMAT;
}

async function handleReadFile(_resources, step, logInfo, runtimeContext) {
  const filePath = path.resolve(step.path);
  const format = resolveFormat(step);
  const buffer = readFileBufferOrNull(filePath);

  if (buffer === null) {
    if (step.optional === true) {
      runtimeContext[step.storeAs] = null;
      logInfo(`File not found, stored null in context.${step.storeAs}: ${filePath}`);
      return null;
    }

    throw new Error(`[Action Runner] readFile: file not found: ${filePath}`);
  }

  const content = decodeFileBuffer(buffer, step.encoding ?? DEFAULT_ENCODING);
  const parsed = parseOutput(content, format, "readFile", filePath);

  // Register before anything else is logged, so the content is masked from here on.
  if (step.secret === true) {
    registerFileSecret(content, parsed);
  }

  runtimeContext[step.storeAs] = parsed;
  logInfo(`Read ${content.length} chars from ${filePath} as ${format}`);
  logInfo(`Stored file content in context.${step.storeAs}`);

  return null;
}

module.exports = {
  handleReadFile,
};
