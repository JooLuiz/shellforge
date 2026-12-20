"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createResources, isConnectedBrowser } = require("../createResources");

function fakeBrowserFactory() {
  const state = { launches: 0, closes: 0, pages: [], onDisconnect: null, connected: true };
  const factory = async (isVerboseMode, onDisconnect) => {
    state.launches += 1;
    state.onDisconnect = onDisconnect;
    state.connected = true;
    return {
      isConnected: () => state.connected,
      newPage: async () => {
        const page = { closed: false, viewport: null, isClosed() { return this.closed; } };
        page.setViewport = async (viewport) => { page.viewport = viewport; };
        state.pages.push(page);
        return page;
      },
      close: async () => {
        state.closes += 1;
        state.connected = false;
      },
    };
  };
  return { state, factory };
}

test("isConnectedBrowser is false for null, missing isConnected, or a disconnected browser", () => {
  assert.equal(isConnectedBrowser(null), false);
  assert.equal(isConnectedBrowser({}), false);
  assert.equal(isConnectedBrowser({ isConnected: "yes" }), false);
  assert.equal(isConnectedBrowser({ isConnected: () => false }), false);
  assert.equal(isConnectedBrowser({ isConnected: () => true }), true);
});

test("getPage opens one page with the default viewport and reuses it while open", async () => {
  const { state, factory } = fakeBrowserFactory();
  const logs = [];
  const resources = createResources(true, (message) => logs.push(message), factory);

  const first = await resources.getPage();
  const second = await resources.getPage();

  assert.equal(first, second);
  assert.equal(state.launches, 1);
  assert.deepEqual(first.viewport, { width: 1540, height: 700 });
  assert.deepEqual(logs, ["Opened Default Browser"]);
});

test("getPage opens a new page on the same browser when the current page was closed", async () => {
  const { state, factory } = fakeBrowserFactory();
  const resources = createResources(false, () => {}, factory);

  const first = await resources.getPage();
  first.closed = true;
  const second = await resources.getPage();

  assert.notEqual(first, second);
  assert.equal(state.launches, 1);
  assert.equal(state.pages.length, 2);
});

test("getPage ignores a page without isClosed and opens a fresh one", async () => {
  const { state, factory } = fakeBrowserFactory();
  const resources = createResources(false, () => {}, factory);

  resources.setPage({ notAPage: true });
  const page = await resources.getPage();

  assert.equal(page, state.pages[0]);
});

test("setPage replaces the page returned by getPage", async () => {
  const { state, factory } = fakeBrowserFactory();
  const resources = createResources(false, () => {}, factory);
  const popup = { isClosed: () => false };

  await resources.getPage();
  resources.setPage(popup);

  assert.equal(await resources.getPage(), popup);
  assert.equal(state.pages.length, 1);
});

test("getBrowser reuses a connected browser and relaunches after disconnect", async () => {
  const { state, factory } = fakeBrowserFactory();
  const resources = createResources(false, () => {}, factory);

  const first = await resources.getBrowser();
  assert.equal(await resources.getBrowser(), first);
  assert.equal(state.launches, 1);

  state.connected = false;
  const second = await resources.getBrowser();
  assert.notEqual(second, first);
  assert.equal(state.launches, 2);
});

test("the disconnect callback drops the cached page so the next getPage relaunches", async () => {
  const { state, factory } = fakeBrowserFactory();
  const resources = createResources(false, () => {}, factory);

  const first = await resources.getPage();
  state.onDisconnect();
  state.connected = false;
  const second = await resources.getPage();

  assert.notEqual(first, second);
  assert.equal(state.launches, 2);
});

test("a relaunch discards a page from the old browser even if it reports open", async () => {
  const { state, factory } = fakeBrowserFactory();
  const resources = createResources(false, () => {}, factory);

  await resources.getBrowser();
  resources.setPage({ isClosed: () => false });
  state.connected = false;
  await resources.getBrowser();
  const page = await resources.getPage();

  assert.equal(page, state.pages[0]);
});

test("closeBrowser closes a connected browser once and clears state; dispose is safe to repeat", async () => {
  const { state, factory } = fakeBrowserFactory();
  const resources = createResources(false, () => {}, factory);

  await resources.getPage();
  await resources.closeBrowser();
  assert.equal(state.closes, 1);

  await resources.dispose();
  await resources.closeBrowser();
  assert.equal(state.closes, 1);

  await resources.getPage();
  assert.equal(state.launches, 2);
  await resources.dispose();
  assert.equal(state.closes, 2);
});

test("closeBrowser does not call close on a browser that is already disconnected", async () => {
  const { state, factory } = fakeBrowserFactory();
  const resources = createResources(false, () => {}, factory);

  await resources.getBrowser();
  state.connected = false;
  await resources.closeBrowser();

  assert.equal(state.closes, 0);
});

test("a non-Error launch failure is stringified and kept as the cause", async () => {
  const resources = createResources(false, () => {}, async () => {
    throw "chrome not found";
  });

  await assert.rejects(resources.getBrowser(), (error) => {
    assert.equal(error.message, "[Action Runner] Failed to initialize browser. chrome not found");
    assert.equal(error.cause, "chrome not found");
    return true;
  });
});

test("a browser without newPage is rejected as unavailable", async () => {
  const resources = createResources(false, () => {}, async () => ({ isConnected: () => true }));

  await assert.rejects(resources.getPage(), /Browser launch failed\. Browser instance is unavailable\./);
});
