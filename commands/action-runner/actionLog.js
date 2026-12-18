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
 * Role: Leveled logger for the "log" step and the current action name it prints.
 * Unlike the runner's logInfo, info/warn/error always print; debug prints only with --verbose.
 * Not in this file: The step itself (handlers/logHandler.js) and its validation (logStepValidator.js).
 * Key dependencies: utils logger, secretRegistry.redactSecrets.
 * See also: action-runner/action-runner.js, action-runner/handlers/invokeActionHandler.js
 */

const { logger } = require("../../utils/logger");
const { consts } = require("../../utils/consts");
const { redactSecrets } = require("./secretRegistry");

const LOG_LEVELS = ["debug", "info", "warn", "error"];
const DEFAULT_LOG_LEVEL = "info";

function createActionLogger(isVerbose) {
  return (level, actionName, text) => {
    if (level === "debug" && !isVerbose) {
      return;
    }

    const prefix = typeof actionName === "string" && actionName.length > 0 ? `[${actionName}] ` : "";
    logger(level, consts.identification.actionRunner)(redactSecrets(`${prefix}${text}`));
  };
}

/**
 * Sets the action name that "log" steps print and returns a function that restores the
 * previous one (used by invokeAction so a child's logs show the child's name).
 */
function enterActionScope(resources, actionName) {
  const parentActionName = resources.actionName;
  resources.actionName = actionName;

  return function restoreActionScope() {
    resources.actionName = parentActionName;
  };
}

module.exports = {
  LOG_LEVELS,
  DEFAULT_LOG_LEVEL,
  createActionLogger,
  enterActionScope,
};
