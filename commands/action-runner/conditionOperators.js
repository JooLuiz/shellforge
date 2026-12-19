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
 * Role: Single list of ifElse condition operators, group keys and leaf fields.
 * Not in this file: Evaluating conditions (conditionEvaluator.js) and validating them (ifElseValidator.js).
 * Key dependencies: none.
 * See also: action-runner/conditionEvaluator.js, action-runner/ifElseValidator.js
 */

// Keep in sync with ui/src/renderer/tabs/custom-actions/utils/ifElseOperators.ts.
const CONDITION_OPERATORS = [
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "exists",
  "contains",
  "in",
  "matches",
  "fileExists",
  "dirExists",
];

const CONDITION_OPERATOR_SET = new Set(CONDITION_OPERATORS);

// Operators that only read "left".
const OPERATORS_WITHOUT_RIGHT = new Set(["exists", "fileExists", "dirExists"]);

// Regex flags allowed with "matches". g and y are left out: they make RegExp.test stateful.
const REGEX_FLAGS_PATTERN = /^(?!.*(.).*\1)[imsu]*$/;

const CONDITION_GROUP_KEYS = ["and", "or", "not"];

const CONDITION_LEAF_KEYS = new Set(["left", "operator", "right", "flags"]);

// Step fields the ifElse handler resolves itself (per leaf, so and/or can short-circuit).
const IF_ELSE_CONDITION_FIELDS = ["left", "operator", "right", "flags", "condition"];

function operatorNeedsRight(operator) {
  return !OPERATORS_WITHOUT_RIGHT.has(operator);
}

module.exports = {
  CONDITION_OPERATORS,
  CONDITION_OPERATOR_SET,
  OPERATORS_WITHOUT_RIGHT,
  REGEX_FLAGS_PATTERN,
  CONDITION_GROUP_KEYS,
  CONDITION_LEAF_KEYS,
  IF_ELSE_CONDITION_FIELDS,
  operatorNeedsRight,
};
