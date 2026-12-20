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
 * Role: Validation for steps that contain nested step arrays (forEach, tryCatch, forEachElement).
 * Not in this file: Leaf field validation (stepFieldValidators.js) and dispatch (normalizeSteps.js).
 * Key dependencies: isContextTemplateReference; nested steps are validated through the injected validateNestedStep callback.
 * See also: action-runner/normalizeSteps.js, action-runner/ifElseValidator.js (ifElse)
 */

const { isContextTemplateReference } = require("./interpolateContext");
const { parseWholeTemplate } = require("./templateDefault");
const { formatStepError } = require("./stepFieldValidators");

// forEach "as" becomes a context key (and "<as>Index"); paths split on ".", so no dots.
const FOR_EACH_AS_NAME_REGEX = /^[A-Za-z_][A-Za-z0-9_]*$/;
const RESERVED_CONTEXT_NAMES = new Set(["errorMessage"]);

const FOR_EACH_ELEMENT_ALLOWED_SUB_ACTIONS = new Set([
  "navigate",
  "type",
  "click",
  "waitForPageState",
  "setWebStorage",
  "closeBrowser",
  "forEachElement",
  "wait",
  "apiRequest",
  "log",
]);

function validateForEachAs(step, actionName, stepIndex) {
  if (step.as === undefined) {
    return;
  }

  if (typeof step.as !== "string" || !FOR_EACH_AS_NAME_REGEX.test(step.as)) {
    throw new Error(
      formatStepError(
        actionName,
        stepIndex,
        'forEach "as" must be a variable name (letters, digits and _, not starting with a digit)'
      )
    );
  }

  if (RESERVED_CONTEXT_NAMES.has(step.as)) {
    throw new Error(
      formatStepError(actionName, stepIndex, `forEach "as" cannot be "${step.as}" (reserved by the runner)`)
    );
  }
}

/** "continueOnError" (forEach, invokeAction) must be a boolean when present. */
function validateContinueOnError(step, actionName, stepIndex) {
  if (step.continueOnError !== undefined && typeof step.continueOnError !== "boolean") {
    throw new Error(
      formatStepError(actionName, stepIndex, `${step.action} "continueOnError" must be true or false`)
    );
  }
}

// "storeFailuresAs" becomes a context key, so it follows the same naming rules as "as".
function validateForEachStoreFailuresAs(step, actionName, stepIndex) {
  if (step.storeFailuresAs === undefined) {
    return;
  }

  const fail = (message) => {
    throw new Error(formatStepError(actionName, stepIndex, message));
  };

  if (typeof step.storeFailuresAs !== "string" || !FOR_EACH_AS_NAME_REGEX.test(step.storeFailuresAs)) {
    fail('forEach "storeFailuresAs" must be a variable name (letters, digits and _, not starting with a digit)');
  }

  if (RESERVED_CONTEXT_NAMES.has(step.storeFailuresAs)) {
    fail(`forEach "storeFailuresAs" cannot be "${step.storeFailuresAs}" (reserved by the runner)`);
  }

  // The list is stored while this loop's item/index keys are saved for restoring, so sharing a
  // name would overwrite the list (or the restored outer value). "as" is validated before this.
  const loopKeys = step.as === undefined ? ["item", "index"] : [step.as, `${step.as}Index`];
  if (loopKeys.includes(step.storeFailuresAs)) {
    fail(`forEach "storeFailuresAs" cannot be "${step.storeFailuresAs}" (this loop's item/index variable)`);
  }

  if (step.continueOnError !== true) {
    fail('forEach "storeFailuresAs" requires "continueOnError": true');
  }
}

function validateForEachStep(step, actionName, stepIndex, validateNestedStep) {
  const hasList = step.list !== undefined;
  const hasCount = step.count !== undefined;

  if (hasList === hasCount) {
    throw new Error(
      formatStepError(
        actionName,
        stepIndex,
        'forEach requires exactly one of "list" (array) or "count" (positive number)'
      )
    );
  }

  if (hasList && !Array.isArray(step.list) && !isContextTemplateReference(step.list)) {
    throw new Error(
      formatStepError(actionName, stepIndex, 'forEach "list" must be an array or a context/env template reference')
    );
  }

  // The handler needs an array, so a "list" fallback can only be [].
  const listTemplate = parseWholeTemplate(step.list);
  if (listTemplate?.hasDefault && listTemplate.defaultSource !== "[]") {
    throw new Error(
      formatStepError(actionName, stepIndex, 'forEach "list" default must be [] (e.g. {{context.items ?? []}})')
    );
  }

  if (hasCount) {
    const isPositiveInteger =
      typeof step.count === "number" &&
      Number.isFinite(step.count) &&
      step.count > 0 &&
      Number.isInteger(step.count);

    if (!isPositiveInteger) {
      throw new Error(
        formatStepError(actionName, stepIndex, 'forEach "count" must be a positive integer')
      );
    }
  }

  validateForEachAs(step, actionName, stepIndex);
  validateContinueOnError(step, actionName, stepIndex);
  validateForEachStoreFailuresAs(step, actionName, stepIndex);

  if (!Array.isArray(step.steps) || step.steps.length === 0) {
    throw new Error(
      formatStepError(actionName, stepIndex, 'forEach requires a non-empty "steps" array')
    );
  }

  step.steps.forEach((subStep, subIndex) =>
    validateNestedStep(subStep, actionName, `${stepIndex}.${subIndex + 1}`)
  );
}

function validateTryCatchStep(step, actionName, stepIndex, validateNestedStep) {
  if (!Array.isArray(step.try) || step.try.length === 0) {
    throw new Error(
      formatStepError(actionName, stepIndex, 'tryCatch requires a non-empty "try" array')
    );
  }

  step.try.forEach((subStep, subIndex) =>
    validateNestedStep(subStep, actionName, `${stepIndex}.try.${subIndex + 1}`)
  );

  if (step.catch !== undefined) {
    if (!Array.isArray(step.catch)) {
      throw new Error(
        formatStepError(actionName, stepIndex, 'tryCatch "catch" must be an array')
      );
    }

    step.catch.forEach((subStep, subIndex) =>
      validateNestedStep(subStep, actionName, `${stepIndex}.catch.${subIndex + 1}`)
    );
  }

  if (step.finally !== undefined) {
    if (!Array.isArray(step.finally)) {
      throw new Error(
        formatStepError(actionName, stepIndex, 'tryCatch "finally" must be an array')
      );
    }

    step.finally.forEach((subStep, subIndex) =>
      validateNestedStep(subStep, actionName, `${stepIndex}.finally.${subIndex + 1}`)
    );
  }
}

function validateForEachElementStep(step, actionName, stepIndex, validateNestedStep) {
  if (!Array.isArray(step.steps) || step.steps.length === 0) {
    throw new Error(
      formatStepError(
        actionName,
        stepIndex,
        'forEachElement requires a non-empty "steps" array'
      )
    );
  }

  const allowedSubActionList = Array.from(
    FOR_EACH_ELEMENT_ALLOWED_SUB_ACTIONS
  ).join(", ");

  step.steps.forEach((subStep, subIndex) => {
    if (
      !subStep ||
      typeof subStep !== "object" ||
      typeof subStep.action !== "string" ||
      !FOR_EACH_ELEMENT_ALLOWED_SUB_ACTIONS.has(subStep.action)
    ) {
      const invalidAction =
        subStep && typeof subStep === "object" && typeof subStep.action === "string"
          ? subStep.action
          : String(subStep?.action);
      throw new Error(
        formatStepError(
          actionName,
          `${stepIndex}.${subIndex + 1}`,
          `forEachElement sub-step action "${invalidAction}" is not allowed. Allowed actions: ${allowedSubActionList}`
        )
      );
    }

    validateNestedStep(subStep, actionName, `${stepIndex}.${subIndex + 1}`);
  });
}

module.exports = {
  validateForEachStep,
  validateTryCatchStep,
  validateForEachElementStep,
  validateContinueOnError,
};
