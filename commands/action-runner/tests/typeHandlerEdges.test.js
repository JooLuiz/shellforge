"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleType } = require("../handlers/browserHandlers/typeHandler");

function createPage(element, calls) {
  return {
    isClosed: () => false,
    focus: async (selector) => calls.push(`focus ${selector}`),
    evaluate: async () => true,
    $eval: async (selector, callback) => {
      calls.push(`$eval ${selector}`);
      return callback(element);
    },
    keyboard: {
      press: async (key) => calls.push(`press ${key}`),
      type: async (value, options) => calls.push(`type ${value} delay=${options.delay}`),
    },
  };
}

function createResources(page) {
  let activePage = page;
  return {
    getBrowser: async () => ({ pages: async () => [activePage] }),
    getPage: async () => activePage,
    setPage: (nextPage) => {
      activePage = nextPage;
    },
  };
}

async function withWindow(windowValue, body) {
  const previous = global.window;
  global.window = windowValue;
  try {
    return await body();
  } finally {
    global.window = previous;
  }
}

const typeStep = (extra = {}) => ({ action: "type", selector: "#q", value: "hi", ...extra });

test("type with retry does not press Backspace on an element that is neither input nor editable", async () => {
  const calls = [];
  const logs = [];

  await handleType(createResources(createPage({ tagName: "DIV" }, calls)), typeStep({ retry: { times: 1 } }), (m) =>
    logs.push(m)
  );

  assert.deepEqual(calls, ["focus #q", "$eval #q", "type hi delay=10"]);
  assert.deepEqual(logs.slice(-1), ["Typed into #q"]);
});

test("type with retry treats an element with select() but a non-string value as not clearable", async () => {
  const calls = [];
  await handleType(createResources(createPage({ select: () => {}, value: 3 }, calls)), typeStep({ retry: { times: 1 } }), () => {});
  assert.equal(calls.includes("press Backspace"), false);
});

test("type with retry skips Backspace for an empty contenteditable and tolerates a null selection", async () => {
  const calls = [];
  const editable = { isContentEditable: true, textContent: null };

  await withWindow({ getSelection: () => null }, () =>
    handleType(createResources(createPage(editable, calls)), typeStep({ retry: { times: 1 } }), () => {})
  );

  assert.deepEqual(calls, ["focus #q", "$eval #q", "type hi delay=10"]);
});

test("type uses the step delay when given (including 0)", async () => {
  const calls = [];
  await handleType(createResources(createPage({}, calls)), typeStep({ delay: 0 }), () => {});
  await handleType(createResources(createPage({}, calls)), typeStep({ delay: 50 }), () => {});
  assert.deepEqual(calls.filter((call) => call.startsWith("type")), ["type hi delay=0", "type hi delay=50"]);
});

test("type inside an iframe without retry types through the frame and keeps the page", async () => {
  const calls = [];
  const frame = {
    focus: async (selector) => calls.push(`frame focus ${selector}`),
    $eval: async () => assert.fail("must not clear without retry"),
    type: async (_selector, value, options) => calls.push(`frame type ${value} delay=${options.delay}`),
    evaluate: async () => true,
    childFrames: () => [],
  };
  const page = createPage({}, calls);
  page.evaluate = async () => false;
  page.$ = async () => ({ contentFrame: () => frame });
  const resources = createResources(page);
  const logs = [];

  await handleType(resources, typeStep({ iframe: "#f", timeout: 1000 }), (m) => logs.push(m));

  assert.deepEqual(calls, ["frame focus #q", "frame type hi delay=10"]);
  assert.equal(await resources.getPage(), page);
  assert.equal(logs.at(-1), "Typed into #q inside iframe #f");
});
