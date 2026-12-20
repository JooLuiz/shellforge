"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");

function normalizeIfElse(fields) {
  return normalizeSteps({ steps: [{ action: "ifElse", then: [], ...fields }] }, "if-else-test");
}

test("accepts the new flat operators", () => {
  assert.doesNotThrow(() => normalizeIfElse({ left: "{{context.a}}", operator: "neq", right: "1" }));
  assert.doesNotThrow(() => normalizeIfElse({ left: "{{context.a}}", operator: "contains", right: "x" }));
  assert.doesNotThrow(() => normalizeIfElse({ left: "{{context.a}}", operator: "in", right: ["x", "y"] }));
  assert.doesNotThrow(() => normalizeIfElse({ left: "{{context.a}}", operator: "in", right: "{{context.list}}" }));
  assert.doesNotThrow(() =>
    normalizeIfElse({ left: "{{context.a}}", operator: "matches", right: "plan", flags: "i" })
  );
  assert.doesNotThrow(() => normalizeIfElse({ left: "C:\\ws\\{{context.t}}", operator: "dirExists" }));
  assert.doesNotThrow(() => normalizeIfElse({ left: "./plan.md", operator: "fileExists" }));
});

test("path operators and exists do not need right", () => {
  assert.throws(
    () => normalizeIfElse({ left: "{{context.a}}", operator: "contains" }),
    /requires a non-empty "right" operand unless operator is "exists", "fileExists" or "dirExists"/
  );
  assert.throws(
    () => normalizeIfElse({ left: "{{context.a}}", operator: "in", right: "" }),
    /requires a non-empty "right" operand \(text or a non-empty list\)/
  );
  assert.throws(
    () => normalizeIfElse({ left: "{{context.a}}", operator: "in", right: [] }),
    /requires a non-empty "right" operand \(text or a non-empty list\)/
  );
  assert.throws(
    () => normalizeIfElse({ left: "{{context.a}}", operator: "eq", right: ["x"] }),
    /requires a non-empty "right" operand unless/
  );
});

test("rejects bad flags and static invalid regexes", () => {
  assert.throws(
    () => normalizeIfElse({ left: "{{context.a}}", operator: "eq", right: "x", flags: "i" }),
    /"flags" is only used with operator "matches"/
  );
  assert.throws(
    () => normalizeIfElse({ left: "{{context.a}}", operator: "matches", right: "x", flags: "g" }),
    /"flags" must use only i, m, s, u/
  );
  assert.throws(
    () => normalizeIfElse({ left: "{{context.a}}", operator: "matches", right: "(" }),
    /"right" is not a valid regex/
  );
  assert.doesNotThrow(() =>
    normalizeIfElse({ left: "{{context.a}}", operator: "matches", right: "{{context.pattern}}" })
  );
});

test("accepts a condition tree", () => {
  const condition = {
    and: [
      { left: "{{context.ws}}", operator: "dirExists" },
      { not: { left: "{{context.name}}", operator: "matches", right: "plan", flags: "i" } },
      { or: [{ left: "{{context.a}}", operator: "eq", right: "1" }, { left: "{{context.b}}", operator: "exists" }] },
    ],
  };
  assert.doesNotThrow(() => normalizeIfElse({ condition }));
});

test("rejects mixing condition with flat fields", () => {
  assert.throws(
    () => normalizeIfElse({ condition: { left: "{{context.a}}", operator: "exists" }, left: "{{context.a}}" }),
    /uses either "condition" or "left"\/"operator"\/"right", not both \(found "left"\)/
  );
});

test("rejects malformed condition trees with the node path", () => {
  assert.throws(() => normalizeIfElse({ condition: "x" }), /ifElse condition must be an object/);
  assert.throws(() => normalizeIfElse({ condition: { and: [] } }), /condition "and" must be a non-empty array/);
  assert.throws(
    () => normalizeIfElse({ condition: { and: [{ left: "{{context.a}}", operator: "exists" }], or: [] } }),
    /condition must have exactly one of "and", "or", "not"/
  );
  assert.throws(
    () => normalizeIfElse({ condition: { not: { left: "{{context.a}}", operator: "exists" }, left: "x" } }),
    /condition must have exactly one of/
  );
  assert.throws(
    () => normalizeIfElse({ condition: { and: [{ left: "{{context.a}}", operator: "exists", rigth: "x" }] } }),
    /condition.and.1 has unknown key "rigth"/
  );
  assert.throws(
    () => normalizeIfElse({ condition: { or: [{ left: "{{context.a}}", operator: "exists" }, { left: "", operator: "eq" }] } }),
    /ifElse condition.or.2 requires a non-empty "left" operand/
  );
  assert.throws(
    () => normalizeIfElse({ condition: { not: { left: "{{context.a}}", operator: "between", right: "1" } } }),
    /ifElse condition.not "operator" must be one of/
  );
});

test("requires a condition when no flat fields are set", () => {
  assert.throws(() => normalizeIfElse({}), /ifElse requires a non-empty "left" operand/);
});

test("checks ?? defaults inside the condition tree", () => {
  assert.throws(
    () => normalizeIfElse({ condition: { left: "{{context.a ?? oops}}", operator: "exists" } }),
    /"condition"/
  );
});
