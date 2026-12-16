"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { interpolateStep } = require("../interpolateContext");
const { redactSecrets, clearSecrets } = require("../secretRegistry");

test("a whole-value template uses the default with its own type when the value is missing", () => {
  const step = {
    name: "{{context.name ?? 'guest'}}",
    retries: "{{context.retries ?? 3}}",
    enabled: "{{context.enabled ?? false}}",
    list: "{{context.items ?? []}}",
  };

  const interpolatedStep = interpolateStep(step, {});

  assert.equal(interpolatedStep.name, "guest");
  assert.equal(interpolatedStep.retries, 3);
  assert.equal(interpolatedStep.enabled, false);
  assert.deepEqual(interpolatedStep.list, []);
});

test("a default is used when the value is null", () => {
  const interpolatedStep = interpolateStep({ source: "{{context.user.name ?? 'guest'}}" }, { user: { name: null } });

  assert.equal(interpolatedStep.source, "guest");
});

test("a mixed string inserts the default as text", () => {
  const step = { command: "echo {{context.name ?? 'guest'}} {{context.count??0}} {{context.items ?? []}}" };

  const interpolatedStep = interpolateStep(step, {});

  assert.equal(interpolatedStep.command, "echo guest 0 []");
});

test("the default is ignored when the value exists, even if it is empty, zero or false", () => {
  const step = {
    empty: "{{context.empty ?? 'fallback'}}",
    zero: "{{context.zero ?? 5}}",
    off: "{{context.off ?? true}}",
    name: "hi {{context.name ?? 'guest'}}",
  };

  const interpolatedStep = interpolateStep(step, { empty: "", zero: 0, off: false, name: "Ana" });

  assert.equal(interpolatedStep.empty, "");
  assert.equal(interpolatedStep.zero, 0);
  assert.equal(interpolatedStep.off, false);
  assert.equal(interpolatedStep.name, "hi Ana");
});

test("an unset env variable uses the default, which is not registered as a secret", () => {
  const envKey = "SF_DEFAULT_TEST_UNSET";
  delete process.env[envKey];

  try {
    const interpolatedStep = interpolateStep({ command: `run {{env.${envKey} ?? 'fallback-value'}}` }, {});

    assert.equal(interpolatedStep.command, "run fallback-value");
    assert.equal(redactSecrets(interpolatedStep.command), "run fallback-value");
  } finally {
    clearSecrets();
  }
});

test("a set env variable ignores the default and is still masked", () => {
  const envKey = "SF_DEFAULT_TEST_SET";
  process.env[envKey] = "real-secret-value";

  try {
    const interpolatedStep = interpolateStep({ command: `run {{env.${envKey} ?? 'fallback'}}` }, {});

    assert.equal(interpolatedStep.command, "run real-secret-value");
    assert.equal(redactSecrets(interpolatedStep.command), "run ***");
  } finally {
    delete process.env[envKey];
    clearSecrets();
  }
});

test("an invalid default throws when the value is missing", () => {
  assert.throws(
    () => interpolateStep({ source: "{{context.name ?? guest}}" }, {}),
    /invalid default in "\{\{context\.name \?\? guest\}\}": use a quoted string, a number, true, false or \[\]/
  );
});

test("a missing value without a default keeps the original error", () => {
  assert.throws(
    () => interpolateStep({ command: "echo {{context.name}}" }, {}),
    /variable "\{\{context\.name\}\}" has no value/
  );
});

test("a default without a path throws instead of reading the whole context", () => {
  assert.throws(
    () => interpolateStep({ source: "{{context. ?? 'x'}}" }, { secret: "value" }),
    /missing path before \?\? in "\{\{context\. \?\? 'x'\}\}"/
  );
});
