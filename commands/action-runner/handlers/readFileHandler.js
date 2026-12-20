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
 * On Windows a WSL path (wsl/wslPaths.js) is read inside WSL (wsl/wslFileOps.js).
 * Key dependencies: readFileHelpers for reading, decoding and secret masking; wslStepTarget, wslFileOps.
 * See also: action-runner/handlers/writeFileHandler.js, action-runner/parseOutput.js
 */

const { parseOutput } = require("../parseOutput");
const { readFileBufferOrNull, decodeFileBuffer, registerFileSecret } = require("./readFileHelpers");
const { displayPath } = require("../wsl/wslPaths");
const { readFileInWsl } = require("../wsl/wslFileOps");
const { resolveFileStepTarget } = require("../wsl/wslStepTarget");

const ERROR_PREFIX = "[Action Runner] readFile:";
const DEFAULT_FORMAT = "text";
const DEFAULT_ENCODING = "utf8";

function resolveFormat(step) {
  return typeof step.format === "string" && step.format.length > 0 ? step.format : DEFAULT_FORMAT;
}

/** A Buffer, or null when the file is missing. WSL errors keep their code in the message. */
async function readTarget(target, filePath, timeoutMs) {
  if (target.kind !== "wsl") {
    return readFileBufferOrNull(target.path);
  }

  try {
    return await readFileInWsl(target, ERROR_PREFIX, { timeoutMs });
  } catch (error) {
    if (typeof error.code !== "string") {
      throw error;
    }
    throw new Error(`${ERROR_PREFIX} cannot read ${filePath}: ${error.code}`, { cause: error });
  }
}

async function handleReadFile(_resources, step, logInfo, runtimeContext) {
  const target = resolveFileStepTarget(step, "path", ERROR_PREFIX);
  const filePath = displayPath(target);
  const format = resolveFormat(step);
  const buffer = await readTarget(target, filePath, step.timeout);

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
