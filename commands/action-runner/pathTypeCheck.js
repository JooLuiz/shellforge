/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Evaluates one ifElse leaf, checking fileExists/dirExists on WSL paths inside WSL. ifElse has
 * no "wsl" option, so only "\\wsl.localhost\<distro>\..." paths are WSL paths; "/x" keeps its Windows
 * meaning. A WSL path that isn't there is false, like on Windows; WSL itself failing (wsl.exe missing,
 * unknown distro) fails the step instead of silently taking the else branch.
 * Not in this file: The other operators and Windows paths (conditionEvaluator.js).
 * Key dependencies: conditionEvaluator, wslPaths, wslFileOps.
 * See also: action-runner/handlers/ifElseHandler.js
 */

const { evaluateCondition } = require("./conditionEvaluator");
const { classifyPath } = require("./wsl/wslPaths");
// Used through the module object (not destructured) so tests can replace it.
const wslFileOps = require("./wsl/wslFileOps");

const TYPE_BY_OPERATOR = { fileExists: "file", dirExists: "dir" };
// ifElse has no "timeout" option; this stops a stuck wsl.exe (e.g. a distro that never starts)
// from hanging the action, with a retryable timeout error.
const WSL_PATH_CHECK_TIMEOUT_MS = 60_000;

/** Like evaluateCondition, but resolves to the result (async for WSL path checks). */
async function evaluateConditionWithWsl(leftValue, operator, rightValue, flags) {
  const expectedType = TYPE_BY_OPERATOR[operator];
  const isPathText = typeof leftValue === "string" && leftValue.trim() !== "";

  if (!expectedType || !isPathText) {
    return evaluateCondition(leftValue, operator, rightValue, flags);
  }

  const target = classifyPath(leftValue);
  if (target.kind !== "wsl") {
    return evaluateCondition(leftValue, operator, rightValue, flags);
  }

  const pathType = await wslFileOps.readPathTypeInWsl(target, "[Action Runner] ifElse:", {
    timeoutMs: WSL_PATH_CHECK_TIMEOUT_MS,
  });
  return pathType === expectedType;
}

module.exports = {
  WSL_PATH_CHECK_TIMEOUT_MS,
  evaluateConditionWithWsl,
};
