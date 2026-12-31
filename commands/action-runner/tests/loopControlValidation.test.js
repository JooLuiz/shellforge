"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");
const { validateLoopControl } = require("../loopControlValidator");

const LOG_STEP = { action: "log", message: "hi" };
const OUTSIDE = /must be inside a while or forEach loop of this action \(directly or inside ifElse\/tryCatch within the loop\)/;

function validate(steps) {
  return normalizeSteps({ steps }, "a");
}

function loop(steps) {
  return { action: "while", left: "a", operator: "eq", right: "a", steps };
}

test("break at the root is rejected with a clear message", () => {
  assert.throws(() => validate([LOG_STEP, { action: "break" }]), {
    message:
      '[Action Runner] Action "a" step 2: "break" must be inside a while or forEach loop of this action (directly or inside ifElse/tryCatch within the loop)',
  });
});

test("continue inside an ifElse at the root is rejected with a branch label", () => {
  assert.throws(
    () => validate([LOG_STEP, { action: "ifElse", left: "a", operator: "exists", then: [{ action: "continue" }] }]),
    (error) => /step 2\.then\.1: "continue"/.test(error.message) && OUTSIDE.test(error.message)
  );
});

test("break inside a tryCatch at the root is rejected", () => {
  assert.throws(() => validate([{ action: "tryCatch", try: [{ action: "break" }] }]), /step 1\.try\.1: "break"/);
});

test("break/continue inside while or forEach is accepted", () => {
  assert.doesNotThrow(() => validate([loop([LOG_STEP, { action: "break" }])]));
  assert.doesNotThrow(() => validate([{ action: "forEach", count: 2, steps: [{ action: "continue" }] }]));
});

test("break/continue in ifElse or tryCatch blocks within a loop is accepted", () => {
  assert.doesNotThrow(() =>
    validate([
      loop([
        { action: "tryCatch", try: [LOG_STEP], catch: [{ action: "break" }], finally: [{ action: "continue" }] },
        { action: "ifElse", left: "a", operator: "exists", then: [LOG_STEP], else: [{ action: "break" }] },
      ]),
    ])
  );
});

test("break inside forEachElement inside a loop is rejected by the allowlist", () => {
  assert.throws(
    () => validate([loop([{ action: "forEachElement", selector: ".x", steps: [{ action: "break" }] }])]),
    /forEachElement sub-step action "break" is not allowed/
  );
});

test("forEachElement resets the loop scope", () => {
  assert.throws(
    () => validateLoopControl([loop([{ action: "forEachElement", steps: [{ action: "break" }] }])], "a"),
    (error) => /step 1\.1\.1: "break"/.test(error.message) && OUTSIDE.test(error.message)
  );
});

test("non-object steps and non-array branches are tolerated", () => {
  assert.doesNotThrow(() => validateLoopControl([null, "x", { action: "ifElse", then: "nope" }], "a"));
  assert.doesNotThrow(() => validateLoopControl(undefined, "a"));
});
