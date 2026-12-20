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
 * Role: Evaluates one ifElse condition leaf and walks and/or/not condition trees.
 * Not in this file: Resolving templates, logging and running branches (handlers/ifElseHandler.js).
 * Key dependencies: conditionOperators.js, Node.js fs/path for fileExists and dirExists.
 * See also: action-runner/handlers/ifElseHandler.js, action-runner/ifElseValidator.js
 */

const fs = require("node:fs");
const path = require("node:path");
const { CONDITION_OPERATOR_SET, REGEX_FLAGS_PATTERN } = require("./conditionOperators");

function coerceComparablePair(leftValue, rightValue) {
  const leftAsNumber = Number(leftValue);
  const rightAsNumber = Number(rightValue);

  if (
    Number.isFinite(leftAsNumber) &&
    Number.isFinite(rightAsNumber) &&
    String(leftValue).trim().length > 0 &&
    String(rightValue).trim().length > 0
  ) {
    return { left: leftAsNumber, right: rightAsNumber };
  }

  return { left: String(leftValue), right: String(rightValue) };
}

function isMissing(value) {
  return value === undefined || value === null;
}

function isStructured(value) {
  return value !== null && typeof value === "object";
}

function describeType(value) {
  return Array.isArray(value) ? "a list" : `an ${typeof value}`;
}

function isNumericLike(value) {
  if (typeof value === "number") {
    return Number.isFinite(value);
  }

  return typeof value === "string" && value.trim().length > 0 && Number.isFinite(Number(value));
}

/**
 * Equality for list items: objects compare by JSON, numbers and numeric text as numbers,
 * everything else as text (so null and booleans never equal 0 or 1).
 */
function itemEquals(item, needle) {
  if (isStructured(item) || isStructured(needle)) {
    return JSON.stringify(item) === JSON.stringify(needle);
  }

  if (isNumericLike(item) && isNumericLike(needle)) {
    return Number(item) === Number(needle);
  }

  return String(item) === String(needle);
}

/** A list contains an equal item; text contains the needle as a substring. Missing → false. */
function containsValue(container, needle, operator) {
  if (isMissing(container)) {
    return false;
  }

  if (Array.isArray(container)) {
    return container.some((item) => itemEquals(item, needle));
  }

  if (isStructured(container)) {
    throw new Error(
      `[Action Runner] ifElse: "${operator}" needs a string or a list to search in, got ${describeType(container)}`
    );
  }

  if (isMissing(needle) || isStructured(needle)) {
    return false;
  }

  return String(container).includes(String(needle));
}

function buildRegex(pattern, flags) {
  const flagText = isMissing(flags) ? "" : String(flags);

  if (!REGEX_FLAGS_PATTERN.test(flagText)) {
    throw new Error(`[Action Runner] ifElse: "flags" must use only i, m, s, u (each once), got "${flagText}"`);
  }

  try {
    return new RegExp(String(pattern), flagText);
  } catch (error) {
    throw new Error(`[Action Runner] ifElse: invalid "matches" pattern: ${error.message}`, { cause: error });
  }
}

function matchesPattern(leftValue, pattern, flags) {
  const regex = buildRegex(pattern, flags);

  if (isMissing(leftValue)) {
    return false;
  }

  if (isStructured(leftValue)) {
    throw new Error(`[Action Runner] ifElse: "matches" needs text to test, got ${describeType(leftValue)}`);
  }

  return regex.test(String(leftValue));
}

function pathHasType(leftValue, expectedType) {
  if (isMissing(leftValue) || isStructured(leftValue) || String(leftValue).trim() === "") {
    return false;
  }

  // Like fs.existsSync: a path that can't be read (no access, invalid path) counts as not there.
  let stats;
  try {
    stats = fs.statSync(path.resolve(String(leftValue)), { throwIfNoEntry: false });
  } catch {
    return false;
  }

  if (!stats) {
    return false;
  }

  return expectedType === "file" ? stats.isFile() : stats.isDirectory();
}

function compareValues(leftValue, operator, rightValue) {
  const comparable = coerceComparablePair(leftValue, rightValue);

  switch (operator) {
    case "eq":
      return comparable.left === comparable.right;
    case "neq":
      return comparable.left !== comparable.right;
    case "gt":
      return comparable.left > comparable.right;
    case "gte":
      return comparable.left >= comparable.right;
    case "lt":
      return comparable.left < comparable.right;
    case "lte":
      return comparable.left <= comparable.right;
    default:
      return false;
  }
}

/** Evaluates one leaf with already resolved operands. */
function evaluateCondition(leftValue, operator, rightValue, flags) {
  if (!CONDITION_OPERATOR_SET.has(operator)) {
    throw new Error(`[Action Runner] ifElse: unsupported operator "${operator}"`);
  }

  switch (operator) {
    case "exists":
      return !isMissing(leftValue) && leftValue !== "";
    case "contains":
      return containsValue(leftValue, rightValue, operator);
    case "in":
      return containsValue(rightValue, leftValue, operator);
    case "matches":
      return matchesPattern(leftValue, rightValue, flags);
    case "fileExists":
      return pathHasType(leftValue, "file");
    case "dirExists":
      return pathHasType(leftValue, "dir");
    default:
      return compareValues(leftValue, operator, rightValue);
  }
}

/**
 * Walks an and/or/not tree. evaluateLeaf(leaf) returns a boolean (or a promise of one, e.g. a
 * fileExists check inside WSL) for a { left, operator, ... } node. Leaves run one after another:
 * "and" stops at the first false leaf and "or" at the first true one, so later leaves are not resolved.
 */
async function evaluateConditionTree(node, evaluateLeaf) {
  if (Array.isArray(node.and)) {
    for (const childNode of node.and) {
      if (!(await evaluateConditionTree(childNode, evaluateLeaf))) {
        return false;
      }
    }
    return true;
  }

  if (Array.isArray(node.or)) {
    for (const childNode of node.or) {
      if (await evaluateConditionTree(childNode, evaluateLeaf)) {
        return true;
      }
    }
    return false;
  }

  if (node.not !== undefined) {
    return !(await evaluateConditionTree(node.not, evaluateLeaf));
  }

  return evaluateLeaf(node);
}

module.exports = {
  evaluateCondition,
  evaluateConditionTree,
};
