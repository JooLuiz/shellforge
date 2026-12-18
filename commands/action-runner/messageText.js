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
 * Role: Turns an interpolated message field into text for the "fail" and "log" steps.
 * A whole-field placeholder keeps its type ("{{context.code}}" can be 404 or an object), so
 * non-text values are shown as text (objects as JSON) instead of being dropped.
 * Not in this file: Default messages (each step decides its own).
 * See also: action-runner/handlers/failHandler.js, action-runner/handlers/logHandler.js
 */

function toDisplayText(value) {
  if (typeof value === "string") {
    return value;
  }

  if (value !== null && typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
}

module.exports = {
  toDisplayText,
};
