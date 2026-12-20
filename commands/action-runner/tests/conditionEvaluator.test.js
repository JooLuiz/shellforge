"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { evaluateCondition, evaluateConditionTree } = require("../conditionEvaluator");

test("neq is the opposite of eq with the same numeric coercion", () => {
  assert.equal(evaluateCondition("3", "neq", 3), false);
  assert.equal(evaluateCondition("3", "neq", "4"), true);
  assert.equal(evaluateCondition("abc", "neq", "abd"), true);
});

test("contains finds list items (eq coercion) and substrings", () => {
  assert.equal(evaluateCondition(["a", "b"], "contains", "b"), true);
  assert.equal(evaluateCondition([1, 2, 3], "contains", "2"), true);
  assert.equal(evaluateCondition(["a"], "contains", "c"), false);
  assert.equal(evaluateCondition([{ id: 1 }], "contains", { id: 1 }), true);
  assert.equal(evaluateCondition([{ id: 1 }], "contains", "[object Object]"), false);
  assert.equal(evaluateCondition("feature-plan.md", "contains", "plan"), true);
  assert.equal(evaluateCondition(12345, "contains", "234"), true);
  assert.equal(evaluateCondition("abc", "contains", "x"), false);
});

test("contains treats a missing container as false and rejects objects", () => {
  assert.equal(evaluateCondition(null, "contains", "a"), false);
  assert.equal(evaluateCondition(undefined, "contains", "a"), false);
  assert.throws(
    () => evaluateCondition({ a: 1 }, "contains", "a"),
    /"contains" needs a string or a list to search in, got an object/
  );
});

test("in checks the left value against the right list or text", () => {
  assert.equal(evaluateCondition("prod", "in", ["dev", "prod"]), true);
  assert.equal(evaluateCondition("qa", "in", ["dev", "prod"]), false);
  assert.equal(evaluateCondition("2", "in", [1, 2]), true);
  assert.equal(evaluateCondition("od", "in", "prod"), true);
  assert.equal(evaluateCondition("x", "in", null), false);
  assert.throws(() => evaluateCondition("a", "in", { a: 1 }), /"in" needs a string or a list/);
});

test("matches tests a regex with optional flags", () => {
  assert.equal(evaluateCondition("Feature-PLAN.md", "matches", "plan", "i"), true);
  assert.equal(evaluateCondition("Feature-PLAN.md", "matches", "plan"), false);
  assert.equal(evaluateCondition("ABC-123", "matches", "^[A-Z]+-\\d+$"), true);
  assert.equal(evaluateCondition(null, "matches", "a"), false);
});

test("matches rejects bad patterns, bad flags and object values", () => {
  assert.throws(() => evaluateCondition("a", "matches", "("), /invalid "matches" pattern/);
  assert.throws(() => evaluateCondition("a", "matches", "a", "g"), /"flags" must use only i, m, s, u/);
  assert.throws(() => evaluateCondition("a", "matches", "a", "ii"), /"flags" must use only/);
  assert.throws(() => evaluateCondition(["a"], "matches", "a"), /"matches" needs text to test, got a list/);
});

test("fileExists and dirExists check the path type", (t) => {
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "shellforge-cond-"));
  t.after(() => fs.rmSync(tempDirectory, { recursive: true, force: true }));
  const filePath = path.join(tempDirectory, "plan.md");
  fs.writeFileSync(filePath, "x");

  assert.equal(evaluateCondition(filePath, "fileExists"), true);
  assert.equal(evaluateCondition(tempDirectory, "fileExists"), false);
  assert.equal(evaluateCondition(tempDirectory, "dirExists"), true);
  assert.equal(evaluateCondition(filePath, "dirExists"), false);
  assert.equal(evaluateCondition(path.join(tempDirectory, "missing"), "fileExists"), false);
  assert.equal(evaluateCondition(path.join(tempDirectory, "missing"), "dirExists"), false);
  assert.equal(evaluateCondition("", "dirExists"), false);
  assert.equal(evaluateCondition(undefined, "fileExists"), false);
});

test("fileExists and dirExists return false for a path that can't be read", (t) => {
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "shellforge-cond-"));
  t.after(() => fs.rmSync(tempDirectory, { recursive: true, force: true }));
  const filePath = path.join(tempDirectory, "plan.md");
  fs.writeFileSync(filePath, "x");

  assert.equal(evaluateCondition("a\0b", "fileExists"), false);
  assert.equal(evaluateCondition("a\0b", "dirExists"), false);
  assert.equal(evaluateCondition(path.join(filePath, "child"), "fileExists"), false);
  assert.equal(evaluateCondition(path.join(filePath, "child"), "dirExists"), false);
});

test("contains/in compare null and booleans as text, not as numbers", () => {
  assert.equal(evaluateCondition([null], "contains", "0"), false);
  assert.equal(evaluateCondition("1", "in", [true]), false);
  assert.equal(evaluateCondition([false], "contains", 0), false);
  assert.equal(evaluateCondition([true], "contains", "true"), true);
  assert.equal(evaluateCondition([1], "contains", "1"), true);
  assert.equal(evaluateCondition([" 2 "], "contains", 2), true);
});

test("evaluateConditionTree combines and/or/not", async () => {
  const leaf = (value) => ({ left: value, operator: "exists" });
  const evaluateLeaf = (node) => evaluateCondition(node.left, node.operator, node.right);

  assert.equal(await evaluateConditionTree({ and: [leaf("a"), leaf("b")] }, evaluateLeaf), true);
  assert.equal(await evaluateConditionTree({ and: [leaf("a"), leaf("")] }, evaluateLeaf), false);
  assert.equal(await evaluateConditionTree({ or: [leaf(""), leaf("b")] }, evaluateLeaf), true);
  assert.equal(await evaluateConditionTree({ or: [leaf(""), leaf(null)] }, evaluateLeaf), false);
  assert.equal(await evaluateConditionTree({ not: leaf("") }, evaluateLeaf), true);
  assert.equal(
    await evaluateConditionTree({ and: [leaf("a"), { not: { or: [leaf(""), leaf(null)] } }] }, evaluateLeaf),
    true
  );
});

test("evaluateConditionTree short-circuits and/or, also with async leaves", async () => {
  const visited = [];
  const evaluateLeaf = async (node) => {
    visited.push(node.left);
    return node.left === "yes";
  };

  await evaluateConditionTree({ or: [{ left: "yes" }, { left: "never" }] }, evaluateLeaf);
  await evaluateConditionTree({ and: [{ left: "no" }, { left: "never" }] }, evaluateLeaf);

  assert.deepEqual(visited, ["yes", "no"]);
});
