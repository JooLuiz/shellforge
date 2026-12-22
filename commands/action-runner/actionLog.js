/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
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
