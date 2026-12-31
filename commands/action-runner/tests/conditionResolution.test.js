"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluateStepCondition, buildRootCondition } = require("../conditionResolution");

test("a flat leaf evaluates without a combined log", async () => {
  const logLines = [];
  const logInfo = (line) => logLines.push(line);

  assert.equal(await evaluateStepCondition({ left: "a", operator: "eq", right: "a" }, {}, logInfo), true);
  assert.equal(await evaluateStepCondition({ left: "a", operator: "eq", right: "b" }, {}, logInfo), false);
  assert.equal(logLines.some((line) => line.startsWith("Combined condition")), false);
});

test("a condition tree logs the combined result", async () => {
  const logLines = [];
  const step = { condition: { or: [{ left: "a", operator: "eq", right: "b" }, { left: "a", operator: "eq", right: "a" }] } };

  assert.equal(await evaluateStepCondition(step, {}, (line) => logLines.push(line)), true);
  assert.ok(logLines.includes("Combined condition → true"));
});

test("an undefined runtime context is tolerated", async () => {
  assert.equal(await evaluateStepCondition({ left: "x", operator: "exists" }, undefined, () => {}), true);
});

test("buildRootCondition returns the tree or the flat leaf", () => {
  const tree = { not: { left: "a", operator: "exists" } };
  assert.equal(buildRootCondition({ condition: tree }), tree);
  assert.deepEqual(buildRootCondition({ left: "a", operator: "eq", right: "b", flags: undefined }), {
    left: "a",
    operator: "eq",
    right: "b",
    flags: undefined,
  });
});
