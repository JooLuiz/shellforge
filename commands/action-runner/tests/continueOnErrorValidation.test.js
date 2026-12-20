"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");

function forEachWith(fields) {
  return {
    steps: [{ action: "forEach", list: ["a"], steps: [{ action: "wait", ms: 1 }], ...fields }],
  };
}

test("normalizeSteps accepts forEach continueOnError with or without storeFailuresAs", () => {
  [
    {},
    { continueOnError: false },
    { continueOnError: true },
    { continueOnError: true, storeFailuresAs: "failures" },
    { continueOnError: true, storeFailuresAs: "_failed2" },
  ].forEach((fields) => {
    assert.doesNotThrow(() => normalizeSteps(forEachWith(fields), "ok"), JSON.stringify(fields));
  });
});

test("normalizeSteps rejects a non-boolean forEach continueOnError", () => {
  ["true", 1, null].forEach((continueOnError) => {
    assert.throws(
      () => normalizeSteps(forEachWith({ continueOnError }), "bad"),
      /forEach "continueOnError" must be true or false/
    );
  });
});

test("normalizeSteps rejects an invalid or reserved storeFailuresAs", () => {
  ["", "2nd", "a.b", "my-list", "{{context.x}}", 5].forEach((storeFailuresAs) => {
    assert.throws(
      () => normalizeSteps(forEachWith({ continueOnError: true, storeFailuresAs }), "bad"),
      /forEach "storeFailuresAs" must be a variable name/,
      JSON.stringify(storeFailuresAs)
    );
  });

  assert.throws(
    () => normalizeSteps(forEachWith({ continueOnError: true, storeFailuresAs: "errorMessage" }), "bad"),
    /forEach "storeFailuresAs" cannot be "errorMessage"/
  );
});

test("normalizeSteps rejects storeFailuresAs equal to this loop's item/index names", () => {
  ["item", "index"].forEach((storeFailuresAs) => {
    assert.throws(
      () => normalizeSteps(forEachWith({ continueOnError: true, storeFailuresAs }), "bad"),
      /forEach "storeFailuresAs" cannot be ".+" \(this loop's item\/index variable\)/
    );
  });

  ["ticket", "ticketIndex"].forEach((storeFailuresAs) => {
    assert.throws(
      () => normalizeSteps(forEachWith({ as: "ticket", continueOnError: true, storeFailuresAs }), "bad"),
      /this loop's item\/index variable/
    );
  });

  assert.doesNotThrow(() =>
    normalizeSteps(forEachWith({ as: "ticket", continueOnError: true, storeFailuresAs: "item" }), "ok")
  );
});

test("normalizeSteps rejects storeFailuresAs without continueOnError: true", () => {
  [{}, { continueOnError: false }].forEach((fields) => {
    assert.throws(
      () => normalizeSteps(forEachWith({ ...fields, storeFailuresAs: "failures" }), "bad"),
      /forEach "storeFailuresAs" requires "continueOnError": true/
    );
  });
});

test("normalizeSteps validates invokeAction continueOnError as a boolean", () => {
  const invoke = (continueOnError) => ({
    steps: [{ action: "invokeAction", name: "child", continueOnError }],
  });

  assert.doesNotThrow(() => normalizeSteps(invoke(true), "ok"));
  assert.doesNotThrow(() => normalizeSteps(invoke(undefined), "ok"));
  assert.throws(
    () => normalizeSteps(invoke("true"), "bad"),
    /invokeAction "continueOnError" must be true or false/
  );
});

test("normalizeSteps accepts a fail step with or without a message", () => {
  assert.doesNotThrow(() => normalizeSteps({ steps: [{ action: "fail" }] }, "ok"));
  assert.doesNotThrow(() =>
    normalizeSteps({ steps: [{ action: "fail", message: "{{context.ticket}} failed" }] }, "ok")
  );
});

test("normalizeSteps rejects a fail step with a non-string message", () => {
  [5, { text: "x" }, ["x"]].forEach((message) => {
    assert.throws(
      () => normalizeSteps({ steps: [{ action: "fail", message }] }, "bad"),
      /fail "message" must be a string/
    );
  });
});

test("normalizeSteps validates fail steps nested in a forEach", () => {
  assert.throws(
    () => normalizeSteps(forEachWith({ steps: [{ action: "fail", message: 1 }] }), "bad"),
    /step 1\.1.*fail "message" must be a string/
  );
});
