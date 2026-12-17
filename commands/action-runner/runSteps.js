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
 * Role: Executes normalized steps sequentially using the unified step registry.
 * Not in this file: Step validation and browser/page low-level interactions.
 * Key dependencies: stepRegistry handlers and interpolation utility.
 * See also: action-runner/stepRegistry.js, action-runner/interpolateContext.js
 */

const { stepHandlers } = require("./stepRegistry");
const { interpolateStep } = require("./interpolateContext");
const { IF_ELSE_CONDITION_FIELDS } = require("./conditionOperators");

const BLOCK_STEPS_WITH_NESTED_INTERPOLATION = new Set([
  "tryCatch",
  "forEachElement",
  "forEach",
]);

// Keep in sync with templateDefaultValidator.js (it repeats this list and RAW_FIELDS_BY_ACTION).
const NESTED_STEP_ARRAY_KEYS = ["steps", "try", "catch", "finally", "then", "else"];

// Fields passed to the handler as written. A transform expression is code: interpolating it
// would paste values (possibly secrets) into the source.
const RAW_FIELDS_BY_ACTION = {
  transform: ["expression"],
};

/** Interpolates every field except `preservedKeys`, which keep their original values. */
function interpolateExcept(step, runtimeContext, preservedKeys) {
  const preservedEntries = preservedKeys
    .filter((preservedKey) => step[preservedKey] !== undefined)
    .map((preservedKey) => [preservedKey, step[preservedKey]]);

  const stepWithoutPreserved = { ...step };
  preservedEntries.forEach(([preservedKey]) => {
    delete stepWithoutPreserved[preservedKey];
  });

  const interpolatedStep = interpolateStep(stepWithoutPreserved, runtimeContext);

  preservedEntries.forEach(([preservedKey, originalValue]) => {
    interpolatedStep[preservedKey] = originalValue;
  });

  return interpolatedStep;
}

// ifElse resolves its condition fields itself, one leaf at a time, so and/or can stop early and
// "exists" can treat a missing value as false. They are still templates: templateDefaultValidator.js
// checks their ?? defaults like any other field.
const IF_ELSE_HANDLER_RESOLVED_KEYS = [...NESTED_STEP_ARRAY_KEYS, ...IF_ELSE_CONDITION_FIELDS];

function interpolateForHandler(step, runtimeContext) {
  if (step.action === "ifElse") {
    return interpolateExcept(step, runtimeContext, IF_ELSE_HANDLER_RESOLVED_KEYS);
  }

  if (BLOCK_STEPS_WITH_NESTED_INTERPOLATION.has(step.action)) {
    return interpolateExcept(step, runtimeContext, NESTED_STEP_ARRAY_KEYS);
  }

  const rawFields = RAW_FIELDS_BY_ACTION[step.action];
  return rawFields
    ? interpolateExcept(step, runtimeContext, rawFields)
    : interpolateStep(step, runtimeContext);
}

async function runSteps(resources, steps, logInfo, runtimeContext) {
  for (let stepIndex = 0; stepIndex < steps.length; stepIndex++) {
    const step = steps[stepIndex];
    const stepNumber = stepIndex + 1;
    const handler = stepHandlers[step.action];

    if (!handler) {
      throw new Error(`[Action Runner] No handler configured for action "${step.action}"`);
    }

    const interpolatedStep = interpolateForHandler(step, runtimeContext);

    logInfo(`Running step ${stepNumber}: ${step.action}`);

    await handler(resources, interpolatedStep, (message) => {
      logInfo(`Step ${stepNumber} (${step.action}) - ${message}`);
    }, runtimeContext);
  }
}

module.exports = {
  runSteps,
};
