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
