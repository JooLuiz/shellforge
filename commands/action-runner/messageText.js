/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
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
