"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");
const { validateTemplateDefaults } = require("../templateDefaultValidator");

function validate(steps) {
  return normalizeSteps({ steps }, "defaults-test");
}

const BRACE_ERROR = /default values can't contain "\{" or "\}"/;

test("a quoted default holding { or } is reported at validation", () => {
  const badValues = [
    "{{context.x ?? '{}'}}",
    'echo {{env.X ?? "{"}}',
    "{{ context.x??'a}b' }}",
    "{{context.cfg ?? '{\"a\":1}'}}",
  ];

  for (const message of badValues) {
    assert.throws(() => validate([{ action: "log", message }]), BRACE_ERROR, message);
  }
});

test("the error names the step, the field and the placeholder", () => {
  assert.throws(
    () => validate([{ action: "log", message: "ok" }, { action: "log", message: "x {{context.x ?? '{}'}} y" }]),
    (error) =>
      error.message ===
      `[Action Runner] Action "defaults-test" step 2: "message": default values can't contain "{" or "}": "{{context.x ?? '{}'}}"`
  );
});

test("a default with braces is found deep in objects and arrays", () => {
  const step = {
    action: "apiRequest",
    url: "https://x.test",
    method: "POST",
    body: { filters: [{ value: "{{context.filter ?? '{}'}}" }] },
  };

  assert.throws(() => validate([step]), /"body": default values can't contain/);
});

test("a default with braces is reported inside nested step arrays", () => {
  const nested = [{ action: "log", message: "{{context.item ?? '}'}}" }];

  assert.throws(() => validate([{ action: "forEach", count: 1, steps: nested }]), BRACE_ERROR);
  assert.throws(() => validate([{ action: "tryCatch", try: [{ action: "log", message: "ok" }], catch: nested }]), BRACE_ERROR);
  assert.throws(
    () => validate([{ action: "ifElse", left: "a", operator: "eq", right: "a", then: [], else: nested }]),
    BRACE_ERROR
  );
});

test("valid defaults and unrelated braces are not flagged", () => {
  const fineValues = [
    "{{context.x ?? 'plain'}}",
    "{{context.x ?? []}} and {literal} text",
    "{{context.x}} {'not': 'a default'}",
    "json: {\"a\": \"{{context.x ?? 'b'}}\"}",
    "{{context.x ?? 'a'}} then '{' later",
    "{{other.x ?? '{}'}}",
    "${var} and {{env.HOME}}",
  ];

  for (const message of fineValues) {
    assert.doesNotThrow(() => validate([{ action: "log", message }]), message);
  }
});

test("a transform expression is never checked for template defaults", () => {
  // The transform validator reports templates in "expression" with its own message.
  const expression = "context.x ?? '{{context.y ?? \"{}\"}}'";
  const step = { action: "transform", expression, storeAs: "{{context.name ?? '{}'}}" };

  assert.doesNotThrow(() => validateTemplateDefaults({ ...step, storeAs: "out" }, "defaults-test", 1));
  assert.throws(() => validateTemplateDefaults(step, "defaults-test", 1), /"storeAs": default values can't contain/);
});
