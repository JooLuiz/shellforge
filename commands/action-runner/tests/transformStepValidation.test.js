"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");

function normalizeTransform(stepFields) {
  return normalizeSteps({ steps: [{ action: "transform", ...stepFields }] }, "demo");
}

test("transform step accepts a valid expression with optional fields", () => {
  assert.doesNotThrow(() =>
    normalizeTransform({ expression: "context.items.map((i) => i.id)", storeAs: "ids", secret: true, timeoutMs: 500 })
  );
});

test("transform step requires expression and storeAs", () => {
  assert.throws(() => normalizeTransform({ storeAs: "ids" }), /missing required field "expression"/);
  assert.throws(() => normalizeTransform({ expression: "1" }), /missing required field "storeAs"/);
  assert.throws(() => normalizeTransform({ expression: "   ", storeAs: "ids" }), /"expression" must be a non-empty string/);
  assert.throws(() => normalizeTransform({ expression: 5, storeAs: "ids" }), /"expression" must be a non-empty string/);
  assert.throws(() => normalizeTransform({ expression: "1", storeAs: "  " }), /"storeAs" must be a non-empty string/);
});

test("transform step rejects {{context.*}} and {{env.*}} templates in the expression", () => {
  assert.throws(
    () => normalizeTransform({ expression: "{{context.items}}.length", storeAs: "count" }),
    /cannot use \{\{\.\.\.\}\} templates; read values directly, e\.g\. context\.issues/
  );
  assert.throws(() => normalizeTransform({ expression: "'{{ env.TOKEN }}'", storeAs: "x" }), /cannot use \{\{\.\.\.\}\} templates/);
});

test("transform step validates timeoutMs bounds", () => {
  [0, -1, 1.5, 10001, "500"].forEach((timeoutMs) => {
    assert.throws(
      () => normalizeTransform({ expression: "1", storeAs: "x", timeoutMs }),
      /"timeoutMs" must be an integer from 1 to 10000/,
      String(timeoutMs)
    );
  });

  assert.doesNotThrow(() => normalizeTransform({ expression: "1", storeAs: "x", timeoutMs: 10000 }));
});

test("transform step reports syntax errors without running the expression", () => {
  assert.throws(
    () => normalizeTransform({ expression: "context.items.map((i) => ", storeAs: "x" }),
    /transform "expression" has a syntax error: /
  );

  delete globalThis.__transformValidationRan;
  normalizeTransform({ expression: "(globalThis.__transformValidationRan = true)", storeAs: "x" });
  assert.equal(globalThis.__transformValidationRan, undefined);
});

test("transform step accepts one trailing semicolon", () => {
  assert.doesNotThrow(() => normalizeTransform({ expression: "context.items.length;", storeAs: "count" }));
  assert.throws(() => normalizeTransform({ expression: "context.items.length;;", storeAs: "count" }), /syntax error/);
});

test("transform step validates nested inside block steps", () => {
  assert.throws(
    () =>
      normalizeSteps(
        { steps: [{ action: "forEach", count: 1, steps: [{ action: "transform", expression: "(", storeAs: "x" }] }] },
        "demo"
      ),
    /syntax error/
  );
});

test("transform step rejects a non-boolean secret", () => {
  assert.throws(() => normalizeTransform({ expression: "1", storeAs: "x", secret: "yes" }), /"secret" must be a boolean/);
});
