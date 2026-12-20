"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { runSteps } = require("../runSteps");

function createIntegrationResources() {
  return {
    runSteps,
  };
}

test("runSteps does not pre-interpolate nested steps of a block step with an empty list", async () => {
  // Scenario: a forEach with an empty list must not interpolate the inner sub-step at the parent level.
  // If parent-level interpolation were applied, the unresolved {{context.missingValue}} placeholder
  // would throw before the (empty) loop body has a chance to skip.
  const resources = createIntegrationResources();
  const runtimeContext = {};

  const parentStep = {
    action: "forEach",
    list: [],
    steps: [
      { action: "setVariable", source: "{{context.missingValue}}", storeAs: "unused" },
    ],
  };

  // Expected: no throw, no iteration, no leftover context keys.
  await runSteps(resources, [parentStep], () => {}, runtimeContext);

  assert.equal("unused" in runtimeContext, false);
  assert.equal("missingValue" in runtimeContext, false);
});

test("runSteps exposes forEach iteration vars to sub-steps via lazy interpolation", async () => {
  // Scenario: sub-steps reference {{context.item}} which is only set per iteration.
  // This only works if parent-level interpolation skipped the nested steps array.
  const resources = createIntegrationResources();
  const runtimeContext = {};

  const parentStep = {
    action: "forEach",
    list: ["alpha", "beta"],
    steps: [
      { action: "setVariable", source: "{{context.item}}", storeAs: "lastItem" },
    ],
  };

  await runSteps(resources, [parentStep], () => {}, runtimeContext);

  assert.equal(runtimeContext.lastItem, "beta");
  assert.equal("item" in runtimeContext, false);
  assert.equal("index" in runtimeContext, false);
});

test("runSteps interpolates non-block step fields", async () => {
  // Scenario: regular steps should have all template fields resolved before the handler runs.
  const resources = createIntegrationResources();
  const runtimeContext = { greeting: "hello" };

  const step = {
    action: "setVariable",
    source: "{{context.greeting}} world",
    storeAs: "message",
  };

  await runSteps(resources, [step], () => {}, runtimeContext);

  assert.equal(runtimeContext.message, "hello world");
});

test("runSteps resolves forEach list from context template reference", async () => {
  const resources = createIntegrationResources();
  const runtimeContext = { userIds: ["alpha", "beta"] };

  const parentStep = {
    action: "forEach",
    list: "{{context.userIds}}",
    steps: [
      { action: "setVariable", source: "{{context.item}}", storeAs: "lastItem" },
    ],
  };

  await runSteps(resources, [parentStep], () => {}, runtimeContext);

  assert.equal(runtimeContext.lastItem, "beta");
  assert.equal("item" in runtimeContext, false);
  assert.equal("index" in runtimeContext, false);
});

test("runSteps passes a transform expression to the handler without interpolation", async () => {
  // Scenario: interpolating code would paste values into the source. The expression must arrive
  // as written, while the step's other fields are still interpolated.
  const resources = createIntegrationResources();
  const runtimeContext = { name: "keys" };

  const transformStep = {
    action: "transform",
    expression: "'{{context.name}}'.length",
    storeAs: "{{context.name}}",
  };

  await runSteps(resources, [transformStep], () => {}, runtimeContext);

  assert.equal(runtimeContext.keys, "{{context.name}}".length);
  assert.equal(transformStep.expression, "'{{context.name}}'.length");
});

test("runSteps lets a nested forEach read the outer entry through as", async () => {
  // Scenario: the outer loop names its entry "ticket", so the inner loop's item does not hide it.
  const resources = createIntegrationResources();
  const runtimeContext = { pairs: [] };

  const parentStep = {
    action: "forEach",
    list: ["A", "B"],
    as: "ticket",
    steps: [
      {
        action: "forEach",
        list: ["x", "y"],
        steps: [
          {
            action: "setVariable",
            source: "{{context.ticket}}{{context.ticketIndex}}-{{context.item}}{{context.index}}",
            storeAs: "lastPair",
          },
        ],
      },
    ],
  };

  await runSteps(resources, [parentStep], () => {}, runtimeContext);

  assert.equal(runtimeContext.lastPair, "B1-y1");
  assert.equal("ticket" in runtimeContext, false);
  assert.equal("ticketIndex" in runtimeContext, false);
  assert.equal("item" in runtimeContext, false);
});

test("runSteps runs no iterations when a missing list falls back to []", async () => {
  const resources = createIntegrationResources();
  const runtimeContext = {};

  const parentStep = {
    action: "forEach",
    list: "{{context.missingList ?? []}}",
    steps: [{ action: "setVariable", source: "{{context.item}}", storeAs: "unused" }],
  };

  await runSteps(resources, [parentStep], () => {}, runtimeContext);

  assert.equal("unused" in runtimeContext, false);
});
