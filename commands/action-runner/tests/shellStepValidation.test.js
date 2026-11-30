"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");

function normalizeShellStep(shellStepOverrides) {
  return normalizeSteps(
    { steps: [{ action: "shell", command: "echo ok", ...shellStepOverrides }] },
    "shell-validation"
  );
}

test("normalizeSteps accepts shell env with string, number, and boolean values", () => {
  assert.doesNotThrow(() =>
    normalizeShellStep({
      env: { TOKEN: "{{env.SECRET}}", PORT: 8080, DEBUG: true },
      forwardEnvToWsl: true,
    })
  );
});

test("normalizeSteps rejects shell env that is not a plain object", () => {
  for (const invalidEnv of [null, "TOKEN=1", ["TOKEN"]]) {
    assert.throws(
      () => normalizeShellStep({ env: invalidEnv }),
      /shell "env" must be an object of string values/
    );
  }
});

test("normalizeSteps rejects shell env with non-scalar values", () => {
  assert.throws(
    () => normalizeShellStep({ env: { NESTED: { value: "x" } } }),
    /shell "env" must be an object of string values/
  );
});

test("normalizeSteps rejects non-boolean forwardEnvToWsl", () => {
  assert.throws(
    () => normalizeShellStep({ env: { TOKEN: "a" }, forwardEnvToWsl: "yes" }),
    /shell "forwardEnvToWsl" must be a boolean/
  );
});

test("normalizeSteps rejects forwardEnvToWsl without env", () => {
  for (const missingEnv of [{}, { env: {} }]) {
    assert.throws(
      () => normalizeShellStep({ ...missingEnv, forwardEnvToWsl: true }),
      /shell "forwardEnvToWsl" requires "env"/
    );
  }
});
