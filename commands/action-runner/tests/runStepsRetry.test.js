"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { runSteps } = require("../runSteps");
const { handleForEachElement } = require("../handlers/browserHandlers/forEachElementHandler");

const noopLogInfo = () => {};

function okResponse(body = { ok: true }) {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    headers: { get: () => "application/json", forEach: () => {} },
    json: async () => body,
    text: async () => JSON.stringify(body),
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
    return okResponse({ call: calls });
  });
  return () => calls;
}

function createResources() {
  const calls = [];
  const resources = {
    runSteps,
    actionName: "sync",
    logMessage: (level, name, text) => calls.push({ level, name, text }),
  };
  return { resources, calls };
}

const apiStep = (retry, extra = {}) => ({
  action: "apiRequest",
  url: "https://api.example.com/items",
  storeAs: "response",
  retry,
  ...extra,
});

test("a failing step is retried until it succeeds and warns for each failed attempt", async (testContext) => {
  const getCalls = mockFlakyFetch(testContext, 2);
  const { resources, calls } = createResources();
  const runtimeContext = {};

  await runSteps(resources, [apiStep({ times: 3, delayMs: 0 })], noopLogInfo, runtimeContext);

  assert.equal(getCalls(), 3);
  assert.deepEqual(runtimeContext.response.body, { call: 3 });
  assert.deepEqual(calls, [
    { level: "warn", name: "sync", text: "Step 1 (apiRequest) attempt 1/4 failed: network down 1. Retrying in 0ms" },
    { level: "warn", name: "sync", text: "Step 1 (apiRequest) attempt 2/4 failed: network down 2. Retrying in 0ms" },
  ]);
});

test("a step that keeps failing stops the action with the attempt count", async (testContext) => {
  const getCalls = mockFlakyFetch(testContext, 10);
  const { resources } = createResources();
  const runtimeContext = {};
  const steps = [apiStep({ times: 1, delayMs: 0 }), { action: "setVariable", source: "ran", storeAs: "after" }];

  await assert.rejects(() => runSteps(resources, steps, noopLogInfo, runtimeContext), {
    message: "network down 2 (failed after 2 attempts)",
  });
  assert.equal(getCalls(), 2);
  assert.equal("after" in runtimeContext, false);
});

test("an interpolation error is not retried", async (testContext) => {
  const getCalls = mockFlakyFetch(testContext, 0);
  const { resources, calls } = createResources();
  const step = apiStep({ times: 3, delayMs: 0 }, { url: "{{context.missingUrl}}" });

  await assert.rejects(() => runSteps(resources, [step], noopLogInfo, {}));
  assert.equal(getCalls(), 0);
  assert.deepEqual(calls, []);
});

test("tryCatch sees only the final error after retries", async (testContext) => {
  mockFlakyFetch(testContext, 10);
  const { resources } = createResources();
  const runtimeContext = {};
  const steps = [
    {
      action: "tryCatch",
      try: [apiStep({ times: 2, delayMs: 0 })],
      catch: [{ action: "setVariable", source: "{{context.errorMessage}}", storeAs: "caught" }],
    },
  ];

  await runSteps(resources, steps, noopLogInfo, runtimeContext);
  assert.equal(runtimeContext.caught, "network down 3 (failed after 3 attempts)");
});

test("forEach continueOnError records one failure per item after its retries", async (testContext) => {
  const getCalls = mockFlakyFetch(testContext, 10);
  const { resources } = createResources();
  const runtimeContext = {};
  const steps = [
    {
      action: "tryCatch",
      try: [
        {
          action: "forEach",
          list: ["a"],
          continueOnError: true,
          storeFailuresAs: "failures",
          steps: [apiStep({ times: 1, delayMs: 0 })],
        },
      ],
      catch: [],
    },
  ];

  // The catch is empty, so the loop's final error is rethrown after recording the failure.
  await assert.rejects(() => runSteps(resources, steps, noopLogInfo, runtimeContext));
  assert.equal(getCalls(), 2);
  assert.equal(runtimeContext.failures.length, 1);
  assert.match(runtimeContext.failures[0].error, /network down 2 \(failed after 2 attempts\)/);
});

test("forEachElement retries a sub-step with retry", async (testContext) => {
  const getCalls = mockFlakyFetch(testContext, 1);
  const page = { evaluate: async (_fn, ...args) => (args.length === 4 ? [{ index: 0, text: "row" }] : undefined) };
  const { resources, calls } = createResources();
  let activePage = page;
  Object.assign(resources, {
    getBrowser: async () => ({}),
    getPage: async () => activePage,
    setPage: (nextPage) => {
      activePage = nextPage;
    },
  });

  await handleForEachElement(
    resources,
    { action: "forEachElement", selector: ".row", steps: [apiStep({ times: 2, delayMs: 0 })] },
    noopLogInfo,
    {}
  );

  assert.equal(getCalls(), 2);
  assert.deepEqual(calls.map((call) => call.text), [
    "Sub-step 1 (apiRequest) attempt 1/3 failed: network down 1. Retrying in 0ms",
  ]);
});
