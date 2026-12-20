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
 * Role: Reads the rel="next" URL from an HTTP Link header (RFC 8288), as used by GitHub-style pagination.
 * Not in this file: The pagination loop (apiPagination.js) and the same-origin check.
 * Key dependencies: Node.js URL.
 * See also: action-runner/handlers/apiPagination.js
 */

// RFC 8288 link-value: <uri-reference> followed by ;-separated params, link-values split by a
// top-level comma. Param values are tokens or quoted-strings; separators inside quotes do not split.
// A top-level "<" also starts a new link-value, so a header missing the comma still parses.
const WHITESPACE = new Set([" ", "	"]);
const TOKEN_STOP = new Set([" ", "	", ";", ",", "=", '"', "<"]);

function skipWhitespace(text, index) {
  let cursor = index;
  while (cursor < text.length && WHITESPACE.has(text[cursor])) {
    cursor += 1;
  }
  return cursor;
}

function readToken(text, index) {
  let cursor = index;
  while (cursor < text.length && !TOKEN_STOP.has(text[cursor])) {
    cursor += 1;
  }
  return { value: text.slice(index, cursor), end: cursor };
}

// `index` points at the opening quote. An unterminated quoted-string yields value null.
function readQuotedString(text, index) {
  let value = "";
  let cursor = index + 1;
  while (cursor < text.length) {
    const char = text[cursor];
    if (char === '"') {
      return { value, end: cursor + 1 };
    }
    if (char === "\\" && cursor + 1 < text.length) {
      cursor += 1;
    }
    value += text[cursor];
    cursor += 1;
  }
  return { value: null, end: cursor };
}

function readParamValue(text, index) {
  return text[index] === '"' ? readQuotedString(text, index) : readToken(text, index);
}

// Reads params after `>` up to the top-level comma or `<`; returns the FIRST rel value (or null).
function readParams(text, index) {
  let rel = null;
  let relSeen = false;
  let cursor = index;
  while (cursor < text.length) {
    cursor = skipWhitespace(text, cursor);
    const char = text[cursor];
    if (char === ",") {
      return { rel, end: cursor + 1 };
    }
    if (char === "<") {
      return { rel, end: cursor };
    }
    if (char === '"') {
      cursor = readQuotedString(text, cursor).end;
      continue;
    }
    if (char !== ";") {
      cursor += 1;
      continue;
    }

    const name = readToken(text, skipWhitespace(text, cursor + 1));
    cursor = skipWhitespace(text, name.end);
    let value = "";
    if (text[cursor] === "=") {
      const parsed = readParamValue(text, skipWhitespace(text, cursor + 1));
      value = parsed.value;
      cursor = parsed.end;
    }
    if (!relSeen && name.value.toLowerCase() === "rel") {
      relSeen = true;
      rel = value;
    }
  }
  return { rel, end: cursor };
}

// Yields { uriReference, rel } for each well-formed link-value; stops at a missing `>`.
function* parseLinkValues(text) {
  let cursor = 0;
  while (cursor < text.length) {
    const open = text.indexOf("<", cursor);
    if (open === -1) {
      return;
    }
    const close = text.indexOf(">", open + 1);
    if (close === -1) {
      return;
    }
    const params = readParams(text, close + 1);
    yield { uriReference: text.slice(open + 1, close), rel: params.rel };
    cursor = params.end;
  }
}

function hasNextRel(relValue) {
  if (typeof relValue !== "string") {
    return false;
  }
  return relValue.toLowerCase().split(/\s+/).includes("next");
}

/**
 * Returns the absolute rel="next" URL (relative URLs resolved against `currentUrl`), or null when
 * the header is empty, has no next link, or the next link is not a valid URL.
 */
function findNextLink(linkHeaderValue, currentUrl) {
  if (typeof linkHeaderValue !== "string" || linkHeaderValue.trim().length === 0) {
    return null;
  }

  for (const { uriReference, rel } of parseLinkValues(linkHeaderValue)) {
    if (!hasNextRel(rel)) {
      continue;
    }

    try {
      return new URL(uriReference.trim(), currentUrl).toString();
    } catch {
      return null;
    }
  }

  return null;
}

module.exports = {
  findNextLink,
};
