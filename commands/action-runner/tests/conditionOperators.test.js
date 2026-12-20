"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  CONDITION_OPERATORS,
  CONDITION_OPERATOR_SET,
  OPERATORS_WITHOUT_RIGHT,
  REGEX_FLAGS_PATTERN,
  operatorNeedsRight,
} = require("../conditionOperators");
const { evaluateCondition } = require("../conditionEvaluator");

test("operatorNeedsRight is false only for exists, fileExists and dirExists", () => {
  const withoutRight = CONDITION_OPERATORS.filter((operator) => !operatorNeedsRight(operator));
  assert.deepEqual(withoutRight, ["exists", "fileExists", "dirExists"]);
  assert.equal(operatorNeedsRight("unknown"), true);
});

test("the operator set matches the list and every operator without right is a known operator", () => {
  assert.equal(CONDITION_OPERATOR_SET.size, CONDITION_OPERATORS.length);
  for (const operator of OPERATORS_WITHOUT_RIGHT) {
    assert.equal(CONDITION_OPERATOR_SET.has(operator), true, operator);
  }
});

test("every listed operator is evaluated by conditionEvaluator", () => {
  const rightFor = { in: ["a"], matches: "a" };
  for (const operator of CONDITION_OPERATORS) {
    const result = evaluateCondition("a", operator, rightFor[operator] ?? "a");
    assert.equal(typeof result, "boolean", operator);
  }
});

test("REGEX_FLAGS_PATTERN accepts unique i, m, s, u flags (or none)", () => {
  for (const flags of ["", "i", "im", "imsu", "usmi"]) {
    assert.equal(REGEX_FLAGS_PATTERN.test(flags), true, flags);
  }
});

test("REGEX_FLAGS_PATTERN rejects g, y, unknown and repeated flags", () => {
  for (const flags of ["g", "y", "ig", "x", "ii", "imi", "I"]) {
    assert.equal(REGEX_FLAGS_PATTERN.test(flags), false, flags);
  }
});
