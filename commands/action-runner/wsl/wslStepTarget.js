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
 * Role: Resolves a path field of readFile, writeFile or apiRequest (saveTo/saveToDir) into a
 * Windows or WSL target (wslPaths.resolveFileTarget), honoring the step's "wslDistro".
 * Config mistakes (not a path, a bad "wslDistro") fail at once, without retries.
 * Not in this file: The path steps, which use handlers/pathStepErrors.resolveStepTarget.
 * Key dependencies: wslPaths, stepRetry.markNotRetryable.
 * See also: action-runner/wsl/wslPaths.js
 */

const { resolveFileTarget } = require("./wslPaths");
const { markNotRetryable } = require("../stepRetry");

/** `prefix` is e.g. "[Action Runner] readFile:". `rawValue` defaults to step[fieldName]. */
function resolveFileStepTarget(step, fieldName, prefix, rawValue = step[fieldName]) {
  if (typeof rawValue !== "string" || rawValue.trim().length === 0) {
    throw markNotRetryable(new Error(`${prefix} "${fieldName}" must be a non-empty path`));
  }

  const { target, issue } = resolveFileTarget(rawValue, { wsl: step.wsl, wslDistro: step.wslDistro });
  if (issue) {
    throw markNotRetryable(new Error(`${prefix} ${issue}`));
  }
  return target;
}

module.exports = {
  resolveFileStepTarget,
};
