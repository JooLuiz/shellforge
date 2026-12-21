/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: "fail" step: stops the action with an error (caught by tryCatch or forEach continueOnError).
 * It does not log: whoever catches the error logs it (forEach, tryCatch, or the runner's top level).
 * Not in this file: Interpolating "message" (runSteps.js) and masking it in logs (action-runner.js).
 * Key dependencies: messageText.toDisplayText.
 * See also: action-runner/failStepValidator.js, action-runner/handlers/tryCatchHandler.js
 */

const { toDisplayText } = require("../messageText");

const DEFAULT_FAIL_MESSAGE = "Action stopped by fail step";

function toMessageText(message) {
  if (message === undefined || message === null) {
    return DEFAULT_FAIL_MESSAGE;
  }

  if (typeof message === "string" && message.trim().length === 0) {
    return DEFAULT_FAIL_MESSAGE;
  }

  return toDisplayText(message);
}

async function handleFail(_resources, step) {
  throw new Error(`[Action Runner] fail: ${toMessageText(step.message)}`);
}

module.exports = {
  handleFail,
  DEFAULT_FAIL_MESSAGE,
};
