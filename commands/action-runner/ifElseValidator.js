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
 * Role: Validates ifElse steps: a single left/operator/right condition or a "condition" and/or/not tree,
 * plus the then/else branches.
 * Not in this file: Evaluating conditions (conditionEvaluator.js) and dispatch (normalizeSteps.js).
 * Key dependencies: conditionOperators.js; nested steps go through the injected validateNestedStep callback.
 * See also: action-runner/conditionOperators.js, action-runner/handlers/ifElseHandler.js
 */

const { formatStepError } = require("./stepFieldValidators");
const {
  CONDITION_OPERATORS,
  CONDITION_OPERATOR_SET,
  OPERATORS_WITHOUT_RIGHT,
  REGEX_FLAGS_PATTERN,
  CONDITION_GROUP_KEYS,
  CONDITION_LEAF_KEYS,
  operatorNeedsRight,
} = require("./conditionOperators");

const FLAT_CONDITION_KEYS = ["left", "operator", "right", "flags"];

function hasTemplate(value) {
  return typeof value === "string" && value.includes("{{");
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function quoteList(names) {
  const quoted = names.map((name) => `"${name}"`);
  return `${quoted.slice(0, -1).join(", ")} or ${quoted[quoted.length - 1]}`;
}

function validateRightOperand(leaf, label, fail) {
  const operator = leaf.operator;

  if (!operatorNeedsRight(operator)) {
    return;
  }

  const isNonEmptyString = typeof leaf.right === "string" && leaf.right.length > 0;
  const isList = operator === "in" && Array.isArray(leaf.right) && leaf.right.length > 0;

  if (!isNonEmptyString && !isList) {
    const expected = operator === "in" ? "a non-empty \"right\" operand (text or a non-empty list)" : 'a non-empty "right" operand';
    fail(`ifElse${label} requires ${expected} unless operator is ${quoteList([...OPERATORS_WITHOUT_RIGHT])}`);
  }
}

function validateMatchesFields(leaf, label, fail) {
  if (leaf.flags !== undefined) {
    if (leaf.operator !== "matches") {
      fail(`ifElse${label} "flags" is only used with operator "matches"`);
    }

    if (typeof leaf.flags !== "string") {
      fail(`ifElse${label} "flags" must be a string`);
    }

    if (!hasTemplate(leaf.flags) && !REGEX_FLAGS_PATTERN.test(leaf.flags)) {
      fail(`ifElse${label} "flags" must use only i, m, s, u (each once)`);
    }
  }

  if (leaf.operator !== "matches" || hasTemplate(leaf.right) || hasTemplate(leaf.flags)) {
    return;
  }

  try {
    new RegExp(leaf.right, leaf.flags ?? "");
  } catch (error) {
    fail(`ifElse${label} "right" is not a valid regex: ${error.message}`);
  }
}

/** label is "" for the flat step fields, or " condition.and.1" for a leaf inside the tree. */
function validateLeaf(leaf, label, fail) {
  if (typeof leaf.left !== "string" || leaf.left.length === 0) {
    fail(`ifElse${label} requires a non-empty "left" operand`);
  }

  if (!CONDITION_OPERATOR_SET.has(leaf.operator)) {
    fail(`ifElse${label} "operator" must be one of: ${CONDITION_OPERATORS.join(", ")}`);
  }

  validateRightOperand(leaf, label, fail);
  validateMatchesFields(leaf, label, fail);
}

function validateConditionNode(node, nodePath, fail) {
  const label = ` ${nodePath}`;

  if (!isPlainObject(node)) {
    fail(`ifElse${label} must be an object`);
  }

  const groupKeys = CONDITION_GROUP_KEYS.filter((groupKey) => node[groupKey] !== undefined);
  const leafKeys = Object.keys(node).filter((key) => CONDITION_LEAF_KEYS.has(key));
  const unknownKeys = Object.keys(node).filter(
    (key) => !CONDITION_LEAF_KEYS.has(key) && !CONDITION_GROUP_KEYS.includes(key)
  );

  if (unknownKeys.length > 0) {
    fail(`ifElse${label} has unknown key "${unknownKeys[0]}"`);
  }

  if (groupKeys.length > 1 || (groupKeys.length === 1 && leafKeys.length > 0)) {
    fail(`ifElse${label} must have exactly one of "and", "or", "not", or be a single condition (left/operator/right)`);
  }

  const [groupKey] = groupKeys;

  if (groupKey === "not") {
    validateConditionNode(node.not, `${nodePath}.not`, fail);
    return;
  }

  if (groupKey) {
    if (!Array.isArray(node[groupKey]) || node[groupKey].length === 0) {
      fail(`ifElse${label} "${groupKey}" must be a non-empty array of conditions`);
    }

    node[groupKey].forEach((childNode, childIndex) =>
      validateConditionNode(childNode, `${nodePath}.${groupKey}.${childIndex + 1}`, fail)
    );
    return;
  }

  validateLeaf(node, label, fail);
}

function validateCondition(step, fail) {
  const flatKeysInUse = FLAT_CONDITION_KEYS.filter((key) => step[key] !== undefined);

  if (step.condition === undefined) {
    validateLeaf(step, "", fail);
    return;
  }

  if (flatKeysInUse.length > 0) {
    fail(`ifElse uses either "condition" or "left"/"operator"/"right", not both (found "${flatKeysInUse[0]}")`);
  }

  validateConditionNode(step.condition, "condition", fail);
}

function validateBranch(step, branchKey, actionName, stepIndex, validateNestedStep, fail) {
  if (!Array.isArray(step[branchKey])) {
    fail(`ifElse "${branchKey}" must be an array`);
  }

  step[branchKey].forEach((subStep, subIndex) =>
    validateNestedStep(subStep, actionName, `${stepIndex}.${branchKey}.${subIndex + 1}`)
  );
}

function validateIfElseStep(step, actionName, stepIndex, validateNestedStep) {
  const fail = (message) => {
    throw new Error(formatStepError(actionName, stepIndex, message));
  };

  validateCondition(step, fail);
  validateBranch(step, "then", actionName, stepIndex, validateNestedStep, fail);

  if (step.else !== undefined) {
    validateBranch(step, "else", actionName, stepIndex, validateNestedStep, fail);
  }
}

module.exports = {
  validateIfElseStep,
};
