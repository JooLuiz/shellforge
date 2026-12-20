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
 * Role: Parses raw text (shell stdout, file content) into text, JSON or a list of lines.
 * Not in this file: Reading files or running commands.
 * Key dependencies: none.
 * See also: action-runner/handlers/shellHandler.js, action-runner/handlers/readFileHandler.js
 */

const OUTPUT_FORMATS = ["text", "json", "lines"];

function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function parseJson(text, label, source) {
  try {
    return JSON.parse(text.trim());
  } catch {
    // JSON.parse messages quote the input, which may hold secrets, so they are not included.
    throw new Error(`[Action Runner] ${label}: ${source} is not valid JSON`);
  }
}

function parseLines(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

// `source` names what is parsed in error messages (e.g. a file path); it must never be the content.
function parseOutput(raw, format, label, source = "output") {
  const text = stripBom(typeof raw === "string" ? raw : String(raw ?? ""));

  if (format === "json") {
    return parseJson(text, label, source);
  }

  if (format === "lines") {
    return parseLines(text);
  }

  if (format === "text") {
    return text;
  }

  throw new Error(
    `[Action Runner] ${label}: unknown format "${format}". Supported: ${OUTPUT_FORMATS.join(", ")}`
  );
}

module.exports = {
  OUTPUT_FORMATS,
  parseOutput,
  stripBom,
};
