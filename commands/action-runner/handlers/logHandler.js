/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: "log" step: prints a message at a level (debug/info/warn/error) with the action name.
 * It never stops the action ("error" only prints; use "fail" to stop) and stores nothing.
 * Not in this file: Interpolating "message" (runSteps.js), the leveled logger and masking (actionLog.js).
 * Key dependencies: resources.logMessage and resources.actionName (set in action-runner.js).
 * See also: action-runner/logStepValidator.js, action-runner/actionLog.js
 */

const { DEFAULT_LOG_LEVEL } = require("../actionLog");
const { toDisplayText } = require("../messageText");

async function handleLog(resources, step, logInfo) {
  const level = step.level ?? DEFAULT_LOG_LEVEL;
  const text = toDisplayText(step.message);

  if (typeof resources.logMessage === "function") {
    resources.logMessage(level, resources.actionName, text);
  } else {
    logInfo(`[${level}] ${text}`);
  }

  return null;
}

module.exports = {
  handleLog,
};
