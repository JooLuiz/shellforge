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
 * Role: Template syntax helpers: the {{scope.path}} pattern (scopes context, env and date) and the optional "?? default" part
 * ({{context.x ?? 'fallback'}}). A default is one literal: a quoted string, a number, true, false or [].
 * Not in this file: Value lookup and secret registration (interpolateContext.js), step errors
 * (templateDefaultValidator.js).
 * Key dependencies: none.
 * See also: action-runner/interpolateContext.js, action-runner/templateDefaultValidator.js
 */

const TEMPLATE_REGEX = /\{\{\s*(context|env|date)\.([^}]+)\s*\}\}/g;
// Only context/env: used for forEach "list", which a {{date.*}} value can never be.
const WHOLE_TEMPLATE_REGEX = /^\{\{\s*(context|env)\.([^}]+)\s*\}\}$/;
const DEFAULT_SEPARATOR = "??";
const NUMBER_LITERAL_REGEX = /^-?\d+(\.\d+)?$/;
const QUOTE_CHARACTERS = new Set(["'", '"']);
const VALID_DEFAULTS_HINT = "use a quoted string, a number, true, false or []";

/** Splits "path ?? default" on the first "??". Without "??", hasDefault is false. */
function splitTemplateExpression(rawExpression) {
  const separatorIndex = rawExpression.indexOf(DEFAULT_SEPARATOR);

  if (separatorIndex === -1) {
    return { path: rawExpression.trim(), hasDefault: false, defaultSource: "" };
  }

  return {
    path: rawExpression.slice(0, separatorIndex).trim(),
    hasDefault: true,
    defaultSource: rawExpression.slice(separatorIndex + DEFAULT_SEPARATOR.length).trim(),
  };
}

/** Parses a value that is exactly one template ("{{context.items ?? []}}"); null for anything else. */
function parseWholeTemplate(text) {
  const match = typeof text === "string" ? text.trim().match(WHOLE_TEMPLATE_REGEX) : null;
  return match ? { scope: match[1], ...splitTemplateExpression(match[2]) } : null;
}

function parseQuotedString(source) {
  const quote = source[0];
  const isQuoted = source.length >= 2 && QUOTE_CHARACTERS.has(quote) && source.endsWith(quote);
  const innerText = isQuoted ? source.slice(1, -1) : "";

  if (!isQuoted || innerText.includes(quote)) {
    return null;
  }

  return { valid: true, value: innerText };
}

/** Returns { valid, value }. Each call returns a new array for "[]". */
function parseDefaultLiteral(source) {
  const quotedString = parseQuotedString(source);
  if (quotedString) {
    return quotedString;
  }

  if (NUMBER_LITERAL_REGEX.test(source)) {
    return { valid: true, value: Number(source) };
  }

  if (source === "true" || source === "false") {
    return { valid: true, value: source === "true" };
  }

  if (source === "[]") {
    return { valid: true, value: [] };
  }

  return { valid: false, value: undefined };
}

function formatInvalidDefaultMessage(templateText) {
  return `invalid default in "${templateText}": ${VALID_DEFAULTS_HINT}`;
}

// Without a path, "{{context. ?? 'x'}}" would read the whole context and never use the default.
function formatMissingPathMessage(templateText) {
  return `missing path before ?? in "${templateText}"`;
}

function findInvalidTemplateInString(text) {
  for (const [templateText, , rawExpression] of text.matchAll(TEMPLATE_REGEX)) {
    const { path, hasDefault, defaultSource } = splitTemplateExpression(rawExpression);

    if (hasDefault && path.length === 0) {
      return formatMissingPathMessage(templateText);
    }

    if (hasDefault && !parseDefaultLiteral(defaultSource).valid) {
      return formatInvalidDefaultMessage(templateText);
    }
  }

  return null;
}

/**
 * Error message for the first template with a "??" problem (missing path or invalid default) inside
 * a string, array or object (searched deeply), or null when every template is fine.
 */
function findInvalidTemplateDefault(value) {
  if (typeof value === "string") {
    return findInvalidTemplateInString(value);
  }

  const children = Array.isArray(value)
    ? value
    : value !== null && typeof value === "object"
      ? Object.values(value)
      : [];

  for (const child of children) {
    const errorMessage = findInvalidTemplateDefault(child);
    if (errorMessage) {
      return errorMessage;
    }
  }

  return null;
}

module.exports = {
  TEMPLATE_REGEX,
  splitTemplateExpression,
  parseWholeTemplate,
  parseDefaultLiteral,
  formatInvalidDefaultMessage,
  formatMissingPathMessage,
  findInvalidTemplateDefault,
};
