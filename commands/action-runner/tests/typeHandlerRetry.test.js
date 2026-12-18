"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleType } = require("../handlers/browserHandlers/typeHandler");

/** Page whose $eval runs the real in-page callback against `element`; records the call order. */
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
      type: async (value) => calls.push(`type ${value}`),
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

function createInput(value) {
  const input = { value, selected: false };
  input.select = () => {
    input.selected = true;
  };
  return input;
}

const typeStep = (extra = {}) => ({ action: "type", selector: "#q", value: "hello", ...extra });

test("type with retry selects and deletes the existing value before typing", async () => {
  const calls = [];
  const input = createInput("hel");

  await handleType(createResources(createPage(input, calls)), typeStep({ retry: { times: 2 } }), () => {});

  assert.equal(input.selected, true);
  assert.deepEqual(calls, ["focus #q", "$eval #q", "press Backspace", "type hello"]);
});

test("type with retry skips Backspace when the field is empty", async () => {
  const calls = [];

  await handleType(createResources(createPage(createInput(""), calls)), typeStep({ retry: { times: 2 } }), () => {});

  assert.deepEqual(calls, ["focus #q", "$eval #q", "type hello"]);
});

test("type with retry clears a contenteditable element", async () => {
  const calls = [];
  const selected = [];
  const editable = { isContentEditable: true, textContent: "partial" };
  // The $eval callback runs in the page, where `window` exists; stand it in for this test.
  globalThis.window = { getSelection: () => ({ selectAllChildren: (element) => selected.push(element) }) };

  try {
    await handleType(createResources(createPage(editable, calls)), typeStep({ retry: { times: 1 } }), () => {});
  } finally {
    delete globalThis.window;
  }

  assert.deepEqual(selected, [editable]);
  assert.deepEqual(calls, ["focus #q", "$eval #q", "press Backspace", "type hello"]);
});

test("type without retry does not touch the existing value", async () => {
  const calls = [];
  const input = createInput("keep");

  await handleType(createResources(createPage(input, calls)), typeStep(), () => {});

  assert.equal(input.selected, false);
  assert.deepEqual(calls, ["focus #q", "type hello"]);
});

test("type with retry inside an iframe clears through the frame and the page keyboard", async () => {
  const calls = [];
  const input = createInput("hel");
  const frame = {
    focus: async (selector) => calls.push(`frame focus ${selector}`),
    $eval: async (selector, callback) => {
      calls.push(`frame $eval ${selector}`);
      return callback(input);
    },
    type: async (_selector, value) => calls.push(`frame type ${value}`),
    evaluate: async () => true,
    childFrames: () => [],
  };
  const page = createPage(createInput(""), calls);
  page.evaluate = async () => false;
  page.$ = async () => ({ contentFrame: () => frame });

  await handleType(
    createResources(page),
    typeStep({ iframe: "#app-frame", timeout: 1000, retry: { times: 1 } }),
    () => {}
  );

  assert.deepEqual(calls, ["frame focus #q", "frame $eval #q", "press Backspace", "frame type hello"]);
});
