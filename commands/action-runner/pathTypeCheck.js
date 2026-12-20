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
const { readPathTypeInWsl } = require("./wsl/wslFileOps");

const TYPE_BY_OPERATOR = { fileExists: "file", dirExists: "dir" };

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

  return (await readPathTypeInWsl(target, "[Action Runner] ifElse:")) === expectedType;
}

module.exports = {
  evaluateConditionWithWsl,
};
