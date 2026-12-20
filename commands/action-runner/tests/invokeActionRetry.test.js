"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { runSteps } = require("../runSteps");
const { normalizeSteps } = require("../normalizeSteps");

const noopLogInfo = () => {};

function okResponse() {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    headers: { get: () => "application/json", forEach: () => {} },
    json: async () => ({ ok: true }),
    text: async () => '{"ok":true}',
  };
}

/** Mocks fetch to throw a network error `failures` times, then answer 200. */
function mockFlakyFetch(testContext, failures) {
  let calls = 0;
  testContext.mock.method(globalThis, "fetch", async () => {
    calls++;
    if (calls <= failures) {
      throw new Error(`network down ${calls}`);
    }
    return okResponse();
  });
  return () => calls;
}

function createResources(childActions = {}) {
  const warnings = [];
  const resources = {
    runSteps,
    normalizeSteps,
    configs: { actionRunner: childActions },
    actionName: "parent",
    logMessage: (level, _name, text) => warnings.push({ level, text }),
  };
  return { resources, warnings };
}

const fetchChild = {
  "fetch-items": { steps: [{ action: "apiRequest", url: "https://api.example.com/items" }] },
};

const invokeStep = (retry, extra = {}) => ({ action: "invokeAction", name: "fetch-items", retry, ...extra });

test("a recovered invokeAction leaves no failedStage behind", async (testContext) => {
  const getCalls = mockFlakyFetch(testContext, 1);
  const { resources } = createResources(fetchChild);
  const runtimeContext = {};

  await runSteps(resources, [invokeStep({ times: 2, delayMs: 0 })], noopLogInfo, runtimeContext);

  assert.equal(getCalls(), 2);
  assert.equal("failedStage" in runtimeContext, false);
});

test("a recovered invokeAction puts an earlier failedStage back", async (testContext) => {
  mockFlakyFetch(testContext, 1);
  const { resources } = createResources(fetchChild);
  const runtimeContext = { failedStage: "earlier" };

  await runSteps(resources, [invokeStep({ times: 2, delayMs: 0 })], noopLogInfo, runtimeContext);

  assert.equal(runtimeContext.failedStage, "earlier");
});

test("an invokeAction that keeps failing still names the child in failedStage", async (testContext) => {
  mockFlakyFetch(testContext, 10);
  const { resources } = createResources(fetchChild);
  const runtimeContext = {};

  await assert.rejects(
    () => runSteps(resources, [invokeStep({ times: 1, delayMs: 0 })], noopLogInfo, runtimeContext),
    { message: /\(failed after 2 attempts\)$/ }
  );
  assert.equal(runtimeContext.failedStage, "fetch-items");
});

test("invokeAction to an unknown action fails at once without retries", async () => {
  const { resources, warnings } = createResources({});
  const step = { action: "invokeAction", name: "typo-name", retry: { times: 5, delayMs: 60000 } };

  await assert.rejects(() => runSteps(resources, [step], noopLogInfo, {}), {
    message: '[Action Runner] invokeAction: action "typo-name" not found in actionRunner config.',
  });
  assert.deepEqual(warnings, []);
});

test("invokeAction whose child has invalid steps fails at once without retries", async () => {
  const { resources, warnings } = createResources({ broken: { steps: [{ action: "nope" }] } });
  const step = { action: "invokeAction", name: "broken", retry: { times: 5, delayMs: 60000 } };

  await assert.rejects(() => runSteps(resources, [step], noopLogInfo, {}), { message: /unknown action "nope"/ });
  assert.deepEqual(warnings, []);
});

test("a missing variable inside the child is not retried", async (testContext) => {
  const getCalls = mockFlakyFetch(testContext, 0);
  const { resources, warnings } = createResources({
    child: { steps: [{ action: "apiRequest", url: "{{context.missingUrl}}" }] },
  });
  const step = { action: "invokeAction", name: "child", retry: { times: 5, delayMs: 60000 } };

  await assert.rejects(() => runSteps(resources, [step], noopLogInfo, {}), {
    message: /^\[Action Runner\] invokeAction "child" failed: /,
  });
  assert.equal(getCalls(), 0);
  assert.deepEqual(warnings, []);
});

test("a shell step whose shell program doesn't exist is not retried", async () => {
  const { resources, warnings } = createResources();
  const step = {
    action: "shell",
    command: "echo hi",
    shell: "shellforge-missing-shell.exe",
    retry: { times: 5, delayMs: 60000 },
  };

  await assert.rejects(() => runSteps(resources, [step], noopLogInfo, {}), {
    message: /failed to start shell: ENOENT$/,
  });
  assert.deepEqual(warnings, []);
});
