"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleApiRequest } = require("../handlers/apiRequestHandler");
const { runSteps } = require("../runSteps");
const { createPageResponse, mockFetchPages } = require("./apiPaginationMocks");

const noopLogInfo = () => {};
const TOKEN = { tokenPath: "nextPageToken", tokenParam: "nextPageToken", itemsPath: "issues" };

// --- redirects (link mode) ---

test("link mode allows the origin the first request was redirected to", async (testContext) => {
  const calls = mockFetchPages(testContext, [
    { url: "https://api.example.com/items", body: [1], headers: { link: '<https://api.example.com/items?page=2>; rel="next"' } },
    { body: [2], headers: { link: '</items?page=3>; rel="next"' } },
    { body: [3] },
  ]);
  const context = {};

  await handleApiRequest({}, { url: "http://api.example.com/items", storeAs: "r", paginate: { type: "link" } }, noopLogInfo, context);

  assert.equal(calls[1].url, "https://api.example.com/items?page=2");
  assert.equal(calls[2].url, "https://api.example.com/items?page=3");
  assert.deepEqual(context.r.items, [1, 2, 3]);
});

test("link mode resolves a relative link against the final URL after a redirect", async (testContext) => {
  const calls = mockFetchPages(testContext, [
    { url: "https://new.example.com/v2/items", body: [1], headers: { link: '</v2/items?page=2>; rel="next"' } },
    { body: [2] },
  ]);

  await handleApiRequest({}, { url: "https://old.example.com/items", paginate: { type: "link" } }, noopLogInfo, {});

  assert.equal(calls[1].url, "https://new.example.com/v2/items?page=2");
});

test("link mode still rejects a third origin after a redirect", async (testContext) => {
  mockFetchPages(testContext, [
    { url: "https://api.example.com/items", body: [1], headers: { link: '<https://evil.example.com/items?page=2>; rel="next"' } },
  ]);

  await assert.rejects(
    () => handleApiRequest({}, { url: "http://api.example.com/items", paginate: { type: "link" } }, noopLogInfo, {}),
    /another origin \(https:\/\/evil\.example\.com\).*or the origin it was redirected to/
  );
});

// --- +json content types ---

test("pagination parses +json content types", async (testContext) => {
  mockFetchPages(testContext, [
    { body: { issues: [1], nextPageToken: "t1" }, headers: { "content-type": "application/vnd.api+json" } },
    { body: { issues: [2] }, headers: { "content-type": "application/hal+json; charset=utf-8" } },
  ]);
  const context = {};

  await handleApiRequest({}, { url: "https://x.test/items", storeAs: "r", paginate: { ...TOKEN } }, noopLogInfo, context);

  assert.deepEqual(context.r.items, [1, 2]);
  assert.deepEqual(context.r.body, { issues: [2] });
});

test("a request without paginate keeps a +json body as text", async (testContext) => {
  testContext.mock.method(globalThis, "fetch", async () =>
    createPageResponse({ body: { a: 1 }, headers: { "content-type": "application/vnd.api+json" } })
  );
  const context = {};

  await handleApiRequest({}, { url: "https://x.test/one", storeAs: "r" }, noopLogInfo, context);

  assert.equal(context.r.body, '{"a":1}');
});

// --- not-retryable errors ---

async function runWithRetry(testContext, pages, paginate, extra = {}) {
  const calls = mockFetchPages(testContext, pages);
  const step = { action: "apiRequest", url: "https://x.test/items", paginate, retry: { times: 3, delayMs: 0 }, ...extra };
  const error = await runSteps({}, [step], noopLogInfo, {}).then(
    () => null,
    (caught) => caught
  );
  return { calls, error };
}

test("maxPages fail is not retried", async (testContext) => {
  const { calls, error } = await runWithRetry(
    testContext,
    [{ body: { issues: [1], nextPageToken: "t1" } }, { body: { issues: [2], nextPageToken: "t2" } }],
    { ...TOKEN, maxPages: 2 }
  );
  assert.match(error.message, /reached maxPages \(2\)/);
  assert.doesNotMatch(error.message, /failed after/);
  assert.equal(error.retryable, false);
  assert.equal(calls.length, 2, "the pages are fetched once");
});

test("a repeated token is not retried", async (testContext) => {
  const { calls, error } = await runWithRetry(
    testContext,
    [{ body: { issues: [1], nextPageToken: "same" } }, { body: { issues: [2], nextPageToken: "same" } }],
    { ...TOKEN }
  );
  assert.match(error.message, /already requested/);
  assert.equal(error.retryable, false);
  assert.equal(calls.length, 2);
});

test("a next link on another origin is not retried", async (testContext) => {
  const { calls, error } = await runWithRetry(
    testContext,
    [{ body: [1], headers: { link: '<https://evil.example.com/?page=2>; rel="next"' } }],
    { type: "link" }
  );
  assert.match(error.message, /another origin/);
  assert.equal(error.retryable, false);
  assert.equal(calls.length, 1);
});

test("a missing itemsPath is not retried", async (testContext) => {
  const { calls, error } = await runWithRetry(testContext, [{ body: { values: [1] } }], { ...TOKEN });
  assert.match(error.message, /no list at itemsPath "issues"/);
  assert.equal(error.retryable, false);
  assert.equal(calls.length, 1);
});

test("a transient failure on a later page is still retried from the first page", async (testContext) => {
  const pages = [
    { body: { issues: [1], nextPageToken: "t1" } },
    { status: 503, body: { error: "busy" } },
    { body: { issues: [1], nextPageToken: "t1" } },
    { body: { issues: [2] } },
  ];
  const calls = mockFetchPages(testContext, pages);
  const context = {};
  const step = { action: "apiRequest", url: "https://x.test/items", storeAs: "r", paginate: { ...TOKEN }, retry: { times: 1, delayMs: 0 } };

  await runSteps({}, [step], noopLogInfo, context);

  assert.equal(calls.length, 4);
  assert.deepEqual(context.r.items, [1, 2], "items from the failed attempt are not kept");
});

// --- starting token in the loop guard ---

test("a starting token in params that the server repeats fails after one request", async (testContext) => {
  const calls = mockFetchPages(testContext, [{ body: { issues: [1], nextPageToken: "abc" } }]);
  await assert.rejects(
    () => handleApiRequest({}, { url: "https://x.test/items", params: { nextPageToken: "abc" }, paginate: { ...TOKEN } }, noopLogInfo, {}),
    /page 1 returned a next page that was already requested/
  );
  assert.equal(calls.length, 1);
});

test("a starting token in the body that the server repeats fails after one request", async (testContext) => {
  const calls = mockFetchPages(testContext, [{ body: { issues: [1], nextPageToken: 7 } }]);
  const step = {
    url: "https://x.test/search",
    method: "POST",
    body: { nextPageToken: 7 },
    paginate: { ...TOKEN, tokenIn: "body" },
  };
  await assert.rejects(() => handleApiRequest({}, step, noopLogInfo, {}), /already requested/);
  assert.equal(calls.length, 1);
});
