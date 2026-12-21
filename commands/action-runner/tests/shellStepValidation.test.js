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
      /shell "env" must be an object of string, number or boolean values/
    );
  }
});

test("normalizeSteps rejects shell env with non-scalar values", () => {
  assert.throws(
    () => normalizeShellStep({ env: { NESTED: { value: "x" } } }),
    /shell "env" must be an object of string, number or boolean values/
  );
});

test("normalizeSteps rejects shell env names that are empty or contain =", () => {
  for (const invalidEnv of [{ "": "x" }, { "A=B": "x" }]) {
    assert.throws(
      () => normalizeShellStep({ env: invalidEnv }),
      /shell "env" names must not be empty or contain "="/
    );
  }
});

test("normalizeSteps rejects non-boolean forwardEnvToWsl", () => {
  assert.throws(
    () => normalizeShellStep({ env: { TOKEN: "a" }, forwardEnvToWsl: "yes" }),
    /shell "forwardEnvToWsl" must be a boolean/
  );
});

test("normalizeSteps accepts every shell outputFormat and an empty one", () => {
  for (const outputFormat of ["text", "json", "lines", ""]) {
    assert.doesNotThrow(() => normalizeShellStep({ outputFormat, storeAs: "result" }));
  }
});

test("normalizeSteps rejects an unknown shell outputFormat", () => {
  assert.throws(
    () => normalizeShellStep({ outputFormat: "csv" }),
    /shell "outputFormat" must be one of: text, json, lines/
  );
});

test("normalizeSteps rejects a shell outputFormat without storeAs", () => {
  for (const missingStoreAs of [{}, { storeAs: "" }]) {
    assert.throws(
      () => normalizeShellStep({ ...missingStoreAs, outputFormat: "json" }),
      /shell "outputFormat" requires "storeAs"/
    );
  }
});

test("normalizeSteps accepts an empty shell outputFormat without storeAs", () => {
  assert.doesNotThrow(() => normalizeShellStep({ outputFormat: "" }));
});

test("normalizeSteps rejects forwardEnvToWsl without env", () => {
  for (const missingEnv of [{}, { env: {} }]) {
    assert.throws(
      () => normalizeShellStep({ ...missingEnv, forwardEnvToWsl: true }),
      /shell "forwardEnvToWsl" requires "env"/
    );
  }
});

test("normalizeSteps accepts liveOutput true or false", () => {
  for (const liveOutput of [true, false]) {
    assert.doesNotThrow(() => normalizeShellStep({ liveOutput }));
  }
});

test("normalizeSteps rejects a non-boolean liveOutput", () => {
  for (const liveOutput of ["true", 1, null]) {
    assert.throws(() => normalizeShellStep({ liveOutput }), /shell "liveOutput" must be a boolean/);
  }
});

test("normalizeSteps rejects liveOutput together with secret", () => {
  assert.throws(
    () => normalizeShellStep({ liveOutput: true, secret: true }),
    /shell "liveOutput" can't be used with "secret"/
  );
  assert.doesNotThrow(() => normalizeShellStep({ liveOutput: false, secret: true }));
});

test("normalizeSteps rejects liveOutput on a step that isn't a shell step", () => {
  for (const liveOutput of [true, false]) {
    assert.throws(
      () => normalizeSteps({ steps: [{ action: "wait", ms: 1, liveOutput }] }, "shell-validation"),
      /"liveOutput" is only supported on shell steps/
    );
  }
});
