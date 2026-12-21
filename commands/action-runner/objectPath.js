/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Reads a value from a nested object with a dot path (array indices as numbers: "items.0.id").
 * getValueByPath follows any property (templates); getOwnValueByPath follows only own fields
 * and in-range array indices (secretPaths), so "constructor" or "items.length" are not found.
 * Not in this file: Template parsing (interpolateContext.js) and secret masking (secretRegistry.js).
 * Key dependencies: none.
 * See also: action-runner/interpolateContext.js, action-runner/secretRegistry.js
 */

function splitPath(pathExpression) {
  return pathExpression
    .split(".")
    .map((pathPart) => pathPart.trim())
    .filter((pathPart) => pathPart.length > 0);
}

function getValueByPath(source, pathExpression) {
  const pathParts = splitPath(pathExpression);

  return pathParts.reduce((currentValue, currentPathPart) => {
    if (currentValue === undefined || currentValue === null) {
      return undefined;
    }

    return currentValue[currentPathPart];
  }, source);
}

function hasOwnPathPart(container, pathPart) {
  if (Array.isArray(container)) {
    return /^\d+$/.test(pathPart) && Number(pathPart) < container.length;
  }

  return Object.hasOwn(container, pathPart);
}

/** Returns { found, value }; found is false when any part is not an own field of its parent. */
function getOwnValueByPath(source, pathExpression) {
  let currentValue = source;

  for (const pathPart of splitPath(pathExpression)) {
    if (currentValue === null || typeof currentValue !== "object" || !hasOwnPathPart(currentValue, pathPart)) {
      return { found: false, value: undefined };
    }

    currentValue = currentValue[pathPart];
  }

  return { found: true, value: currentValue };
}

module.exports = {
  getValueByPath,
  getOwnValueByPath,
};
