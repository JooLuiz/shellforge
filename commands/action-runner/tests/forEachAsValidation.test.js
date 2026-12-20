"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");

function forEachWithAs(asValue) {
  return {
    steps: [
      { action: "forEach", list: ["a"], as: asValue, steps: [{ action: "shell", command: "echo" }] },
    ],
  };
}

test("normalizeSteps accepts forEach with a valid as name", () => {
  ["ticket", "_row", "item2", "pullRequest"].forEach((asValue) => {
    const steps = normalizeSteps(forEachWithAs(asValue), "forEach-as");
    assert.equal(steps[0].as, asValue);
  });
});

test("normalizeSteps rejects forEach with an invalid as name", () => {
  ["", "2nd", "ticket.key", "my-ticket", "{{context.name}}", 5, null].forEach((asValue) => {
    assert.throws(
      () => normalizeSteps(forEachWithAs(asValue), "forEach-as-invalid"),
      /forEach "as" must be a variable name/,
      `expected ${JSON.stringify(asValue)} to be rejected`
    );
  });
});

test("normalizeSteps rejects forEach as names reserved by the runner", () => {
  assert.throws(
    () => normalizeSteps(forEachWithAs("errorMessage"), "forEach-as-reserved"),
    /forEach "as" cannot be "errorMessage"/
  );
});

test("normalizeSteps rejects an invalid template default with the field and step", () => {
  const actionConfig = {
    steps: [{ action: "shell", command: "echo {{context.name ?? guest}}" }],
  };

  assert.throws(
    () => normalizeSteps(actionConfig, "bad-default"),
    /step 1: "command": invalid default in "\{\{context\.name \?\? guest\}\}"/
  );
});

test("normalizeSteps reports an invalid template default inside a nested step with its own index", () => {
  const actionConfig = {
    steps: [
      {
        action: "forEach",
        list: "{{context.items ?? []}}",
        steps: [{ action: "apiRequest", url: "https://example.com", headers: { "X-Id": "{{context.id ?? id}}" } }],
      },
    ],
  };

  assert.throws(
    () => normalizeSteps(actionConfig, "bad-nested-default"),
    /step 1\.1: "headers": invalid default/
  );
});

test("normalizeSteps accepts valid template defaults and skips transform expressions", () => {
  const actionConfig = {
    steps: [
      { action: "shell", command: "echo {{context.name ?? 'guest'}} {{env.PORT ?? 8080}}" },
      { action: "forEach", list: "{{context.items ?? []}}", steps: [{ action: "wait", ms: 1 }] },
      { action: "transform", expression: "context.count ?? 0", storeAs: "count" },
    ],
  };

  const steps = normalizeSteps(actionConfig, "valid-defaults");

  assert.equal(steps.length, 3);
});

test("normalizeSteps rejects a default without a path", () => {
  const actionConfig = { steps: [{ action: "shell", command: "echo {{context. ?? 'x'}}" }] };

  assert.throws(
    () => normalizeSteps(actionConfig, "missing-path"),
    /step 1: "command": missing path before \?\?/
  );
});

test("normalizeSteps requires [] as the default of a forEach list", () => {
  ["{{context.items ?? 'abc'}}", "{{context.items ?? 0}}", "{{env.ITEMS ?? true}}"].forEach((list) => {
    const actionConfig = { steps: [{ action: "forEach", list, steps: [{ action: "wait", ms: 1 }] }] };

    assert.throws(
      () => normalizeSteps(actionConfig, "list-default"),
      /forEach "list" default must be \[\]/,
      `expected ${list} to be rejected`
    );
  });
});

test("normalizeSteps accepts a forEach list with a [] default or without a default", () => {
  ["{{context.items ?? []}}", "{{ context.items??[] }}", "{{context.items}}"].forEach((list) => {
    const actionConfig = { steps: [{ action: "forEach", list, steps: [{ action: "wait", ms: 1 }] }] };

    assert.equal(normalizeSteps(actionConfig, "list-default-ok")[0].list, list);
  });
});
