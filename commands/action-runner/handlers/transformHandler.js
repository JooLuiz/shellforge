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
 * Role: Runs a transform step's expression over a copy of the runtime context and stores the result.
 * Not in this file: The vm sandbox (transformSandbox.js) and validation (transformStepValidator.js).
 * Key dependencies: transformSandbox, secretRegistry.
 * See also: action-runner/transformSandbox.js, action-runner/runSteps.js
 */

const { runTransformExpression } = require("../transformSandbox");
const { registerSecretValue } = require("../secretRegistry");
const { INTERNAL_CONTEXT_KEY } = require("./invokeActionHandler");

// The runner's internal call-depth counter is not part of the data an expression works on.
function buildExpressionContext(runtimeContext) {
  return Object.fromEntries(Object.entries(runtimeContext).filter(([key]) => key !== INTERNAL_CONTEXT_KEY));
}

// Describes the result without its content, which may be large or secret.
function describeShape(value) {
  if (value === null) {
    return "null";
  }

  if (Array.isArray(value)) {
    return `array(${value.length})`;
  }

  if (typeof value === "object") {
    return `object(${Object.keys(value).length} keys)`;
  }

  return typeof value;
}

async function handleTransform(_resources, step, logInfo, runtimeContext) {
  const result = runTransformExpression(step.expression, buildExpressionContext(runtimeContext), step.timeoutMs);

  // Register before anything else is logged, so the result is masked from here on.
  if (step.secret === true) {
    registerSecretValue(result);
  }

  runtimeContext[step.storeAs] = result;
  logInfo(`Stored ${describeShape(result)} in context.${step.storeAs}`);

  return null;
}

module.exports = {
  handleTransform,
  describeShape,
};
