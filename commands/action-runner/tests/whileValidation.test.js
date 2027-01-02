"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");

const LOG_STEP = { action: "log", message: "hi" };

function validate(fields) {
  return normalizeSteps({ steps: [{ action: "while", left: "a", operator: "eq", right: "a", steps: [LOG_STEP], ...fields }] }, "a");
}

test("a valid while passes, with and without maxIterations / as", () => {
  assert.doesNotThrow(() => validate({}));
  assert.doesNotThrow(() => validate({ maxIterations: 5, as: "attempt" }));
});

test("a combined condition passes", () => {
  assert.doesNotThrow(() =>
    normalizeSteps(
      { steps: [{ action: "while", condition: { not: { left: "a", operator: "exists" } }, steps: [LOG_STEP] }] },
      "a"
    )
  );
});

test("maxIterations must be a positive integer", () => {
  for (const maxIterations of [0, -1, 1.5, "10", null]) {
    assert.throws(() => validate({ maxIterations }), {
      message: '[Action Runner] Action "a" step 1: while "maxIterations" must be a positive integer',
    });
  }
});

test("an invalid as is rejected with a while message", () => {
  assert.throws(() => validate({ as: "1x" }), /step 1: while "as" must be a variable name/);
  assert.throws(() => validate({ as: "a.b" }), /step 1: while "as" must be a variable name/);
  assert.throws(() => validate({ as: "errorMessage" }), /step 1: while "as" cannot be "errorMessage"/);
});

test("condition errors are reported with the while prefix", () => {
  assert.throws(() => validate({ left: undefined }), /step 1: while requires a non-empty "left" operand/);
  assert.throws(() => validate({ operator: "nope" }), /step 1: while "operator" must be one of/);
  assert.throws(
    () => validate({ condition: { left: "a", operator: "exists" } }),
    /step 1: while uses either "condition" or "left"\/"operator"\/"right", not both/
  );
});

test("steps must be present and non-empty", () => {
  assert.throws(
    () => normalizeSteps({ steps: [{ action: "while", left: "a", operator: "exists" }] }, "a"),
    /missing required field "steps" for action "while"/
  );
  assert.throws(() => validate({ steps: [] }), /while requires a non-empty "steps" array/);
});

test("an invalid nested sub-step is reported with its label", () => {
  assert.throws(() => validate({ steps: [{ action: "nope" }] }), /step 1\.1: unknown action "nope"/);
});

test("retry is not supported on while, break or continue", () => {
  assert.throws(() => validate({ retry: { times: 1 } }), /"retry" is not supported on while steps/);
  assert.throws(
    () => validate({ steps: [{ action: "break", retry: { times: 1 } }] }),
    /"retry" is not supported on break steps/
  );
});
