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
