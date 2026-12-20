"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleForEachElement } = require("../handlers/browserHandlers/forEachElementHandler");
const { createMockPage, createMockResources } = require("./forEachElementTestUtils");

test("forEachElement runtime allows wait sub-step", async () => {
  const page = createMockPage([{ index: 0, text: "entry-1" }]);
  const resources = createMockResources(page);
  const runtimeContext = {};

  await assert.doesNotReject(() =>
    handleForEachElement(
      resources,
      {
        action: "forEachElement",
        selector: ".row",
        steps: [{ action: "wait", ms: 1 }],
      },
      () => {},
      runtimeContext
    )
  );
});

test("forEachElement runtime allows log sub-step and logs once per element", async () => {
  const page = createMockPage([
    { index: 0, text: "entry-1" },
    { index: 1, text: "entry-2" },
  ]);
  const resources = createMockResources(page);
  const calls = [];
  resources.actionName = "scrape";
  resources.logMessage = (level, name, text) => calls.push({ level, name, text });

  await handleForEachElement(
    resources,
    {
      action: "forEachElement",
      selector: ".row",
      steps: [{ action: "log", level: "warn", message: "row for {{context.user}}" }],
    },
    () => {},
    { user: "ana" }
  );

  assert.deepEqual(calls, [
    { level: "warn", name: "scrape", text: "row for ana" },
    { level: "warn", name: "scrape", text: "row for ana" },
  ]);
});

test("forEachElement runtime allows apiRequest sub-step", async () => {
  const page = createMockPage([{ index: 0, text: "entry-1" }]);
  const resources = createMockResources(page);
  const runtimeContext = {};
  const originalFetch = global.fetch;

  global.fetch = async () => ({
    ok: true,
    status: 200,
    statusText: "OK",
    headers: {
      get(headerName) {
        if (headerName.toLowerCase() === "content-type") {
          return "application/json";
        }
        return null;
      },
      forEach(callback) {
        callback("application/json", "content-type");
      },
    },
    async json() {
      return { tracked: true };
    },
    async text() {
      return "";
    },
  });

  try {
    await assert.doesNotReject(() =>
      handleForEachElement(
        resources,
        {
          action: "forEachElement",
          selector: ".row",
          steps: [{ action: "apiRequest", url: "https://example.com/track", storeAs: "apiResult" }],
        },
        () => {},
        runtimeContext
      )
    );

    assert.equal(runtimeContext.apiResult.status, 200);
    assert.deepEqual(runtimeContext.apiResult.body, { tracked: true });
  } finally {
    global.fetch = originalFetch;
  }
});

test("forEachElement runtime rejects disallowed shell sub-step", async () => {
  const page = createMockPage([{ index: 0, text: "entry-1" }]);
  const resources = createMockResources(page);

  await assert.rejects(
    () =>
      handleForEachElement(
        resources,
        {
          action: "forEachElement",
          selector: ".row",
          steps: [{ action: "shell", command: "echo invalid" }],
        },
        () => {},
        {}
      ),
    /Unsupported sub-step action "shell"/
  );
});

test("forEachElement skips processing when no valid entries are found", async () => {
  const page = createMockPage([]);
  const resources = createMockResources(page);
  const logMessages = [];

  await handleForEachElement(
    resources,
    {
      action: "forEachElement",
      selector: ".row",
      steps: [{ action: "wait", ms: 1 }],
    },
    (message) => logMessages.push(message),
    {}
  );

  assert.match(logMessages.join("\n"), /Found 0 valid element\(s\) to process/);
});

test("forEachElement runs clickSelector before sub-steps when configured", async () => {
  const evaluateCalls = [];
  const page = {
    async evaluate(evaluateFn, ...args) {
      evaluateCalls.push(args);

      if (args.length === 4) {
        return [{ index: 0, text: "entry-1" }];
      }

      return undefined;
    },
  };
  const resources = createMockResources(page);

  await handleForEachElement(
    resources,
    {
      action: "forEachElement",
      selector: ".row",
      clickSelector: ".action-button",
      steps: [{ action: "wait", ms: 1 }],
    },
    () => {},
    {}
  );

  assert.equal(evaluateCalls.some((args) => args[0] === ".action-button"), true);
});

test("forEachElement supports navigate browser sub-step", async () => {
  const navigatedUrls = [];
  const page = createMockPage([{ index: 0, text: "entry-1" }]);
  page.goto = async (url) => {
    navigatedUrls.push(url);
  };
  page.isClosed = () => false;
  const resources = createMockResources(page);

  await handleForEachElement(
    resources,
    {
      action: "forEachElement",
      selector: ".row",
      steps: [{ action: "navigate", url: "https://example.com/item" }],
    },
    () => {},
    {}
  );

  assert.deepEqual(navigatedUrls, ["https://example.com/item"]);
});

test("forEachElement retries a failing sub-step per its retry config and logs with the sub-step prefix", async () => {
  const page = createMockPage([{ index: 0, text: "entry-1" }]);
  let attempts = 0;
  page.isClosed = () => false;
  page.goto = async () => {
    attempts += 1;
    if (attempts === 1) {
      throw new Error("net::ERR_TIMED_OUT");
    }
  };
  const logMessages = [];

  await handleForEachElement(
    createMockResources(page),
    {
      action: "forEachElement",
      selector: ".row",
      steps: [{ action: "navigate", url: "https://example.com", retry: { times: 1, delayMs: 0 } }],
    },
    (message) => logMessages.push(message),
    {}
  );

  assert.equal(attempts, 2);
  assert.ok(logMessages.includes("  Sub-step 1: navigate"));
  assert.ok(logMessages.some((line) => line.startsWith("  Sub-step 1 (navigate) - [warn] Sub-step 1 (navigate) attempt 1/2 failed")));
  assert.ok(logMessages.includes("  Sub-step 1 (navigate) - succeeded on attempt 2/2"));
});

test("forEachElement does not retry a sub-step whose template cannot be resolved", async () => {
  const page = createMockPage([{ index: 0, text: "entry-1" }]);
  let gotoCalls = 0;
  page.goto = async () => {
    gotoCalls += 1;
  };

  await assert.rejects(
    handleForEachElement(
      createMockResources(page),
      {
        action: "forEachElement",
        selector: ".row",
        steps: [{ action: "navigate", url: "{{context.missing}}", retry: { times: 3, delayMs: 0 } }],
      },
      () => {},
      {}
    ),
    (error) => error.retryable === false && /missing/.test(error.message)
  );
  assert.equal(gotoCalls, 0);
});

test("forEachElement interpolates sub-steps per element with the latest context", async () => {
  const page = createMockPage([
    { index: 0, text: "a" },
    { index: 1, text: "b" },
  ]);
  const urls = [];
  page.isClosed = () => false;
  page.goto = async (url) => urls.push(url);
  const runtimeContext = { n: 1 };
  const resources = createMockResources(page);
  resources.actionName = "loop";
  resources.logMessage = () => {
    runtimeContext.n += 1;
  };

  await handleForEachElement(
    resources,
    {
      action: "forEachElement",
      selector: ".row",
      steps: [
        { action: "navigate", url: "https://x.test/{{context.n}}" },
        { action: "log", message: "bump" },
      ],
    },
    () => {},
    runtimeContext
  );

  assert.deepEqual(urls, ["https://x.test/1", "https://x.test/2"]);
});

test("forEachElement clears the marker on, and keeps, the page a sub-step switched to", async () => {
  const firstPage = createMockPage([{ index: 0, text: "entry-1" }]);
  const popupCalls = [];
  const popup = {
    isClosed: () => false,
    evaluate: async (_fn, ...args) => popupCalls.push(args.length),
  };
  const resources = createMockResources(firstPage);
  resources.logMessage = () => resources.setPage(popup);

  await handleForEachElement(
    resources,
    { action: "forEachElement", selector: ".row", steps: [{ action: "log", message: "open popup" }] },
    () => {},
    {}
  );

  assert.deepEqual(popupCalls, [0]);
  assert.equal(await resources.getPage(), popup);
});
