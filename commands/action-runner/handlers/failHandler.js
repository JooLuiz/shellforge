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
 * Role: "fail" step: stops the action with an error (caught by tryCatch or forEach continueOnError).
 * It does not log: whoever catches the error logs it (forEach, tryCatch, or the runner's top level).
 * Not in this file: Interpolating "message" (runSteps.js) and masking it in logs (action-runner.js).
 * Key dependencies: none.
 * See also: action-runner/failStepValidator.js, action-runner/handlers/tryCatchHandler.js
 */

const DEFAULT_FAIL_MESSAGE = "Action stopped by fail step";

/**
 * A whole-field placeholder keeps its type ("{{context.code}}" can be 404 or an object), so
 * non-text values are shown as text (objects as JSON) instead of being dropped.
 */
function toMessageText(message) {
  if (message === undefined || message === null) {
    return DEFAULT_FAIL_MESSAGE;
  }

  if (typeof message === "string") {
    return message.trim().length > 0 ? message : DEFAULT_FAIL_MESSAGE;
  }

  return typeof message === "object" ? JSON.stringify(message) : String(message);
}

async function handleFail(_resources, step) {
  throw new Error(`[Action Runner] fail: ${toMessageText(step.message)}`);
}

module.exports = {
  handleFail,
  DEFAULT_FAIL_MESSAGE,
};
