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

// One link-value: <uri-reference> followed by ;-separated params.
const LINK_VALUE_PATTERN = /<([^>]*)>([^<]*)/g;
const REL_PARAM_PATTERN = /;\s*rel\s*=\s*(?:"([^"]*)"|([^\s;,]+))/i;

function hasNextRel(paramsText) {
  const relMatch = REL_PARAM_PATTERN.exec(paramsText);
  if (!relMatch) {
    return false;
  }

  const relValue = relMatch[1] ?? relMatch[2] ?? "";
  return relValue
    .toLowerCase()
    .split(/\s+/)
    .includes("next");
}

/**
 * Returns the absolute rel="next" URL (relative URLs resolved against `currentUrl`), or null when
 * the header is empty, has no next link, or the next link is not a valid URL.
 */
function findNextLink(linkHeaderValue, currentUrl) {
  if (typeof linkHeaderValue !== "string" || linkHeaderValue.trim().length === 0) {
    return null;
  }

  for (const [, uriReference, paramsText] of linkHeaderValue.matchAll(LINK_VALUE_PATTERN)) {
    if (!hasNextRel(paramsText)) {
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
