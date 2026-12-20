"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleApiRequest } = require("../handlers/apiRequestHandler");
const { clearSecrets, redactSecrets } = require("../secretRegistry");
const { mockFetchPages } = require("./apiPaginationMocks");

const noopLogInfo = () => {};
const GH_URL = "https://api.github.com/repos/o/r/issues";

test.beforeEach(() => clearSecrets());

test("link pagination follows rel=next and reads a list body without itemsPath", async (testContext) => {
  const calls = mockFetchPages(testContext, [
    { body: [{ id: 1 }, { id: 2 }], headers: { link: `<${GH_URL}?page=2>; rel="next", <${GH_URL}?page=3>; rel="last"` } },
    { body: [{ id: 3 }], headers: { link: `</repos/o/r/issues?page=3>; rel="next"` } },
    { body: [{ id: 4 }], headers: { link: `<${GH_URL}?page=1>; rel="first"` } },
  ]);
  const context = {};

  await handleApiRequest({}, { url: GH_URL, params: { per_page: 2 }, storeAs: "issues", paginate: { type: "link" } }, noopLogInfo, context);

  assert.equal(calls[0].url, `${GH_URL}?per_page=2`);
  assert.equal(calls[1].url, `${GH_URL}?page=2`, "the next URL is used as-is");
  assert.equal(calls[2].url, `${GH_URL}?page=3`, "a relative next link is resolved");
  assert.deepEqual(context.issues.items.map((issue) => issue.id), [1, 2, 3, 4]);
  assert.equal(context.issues.pageCount, 3);
  assert.equal(context.issues.stopReason, "noNextPage");
});

test("link pagination sends the same headers and auth on every page", async (testContext) => {
  const calls = mockFetchPages(testContext, [
    { body: [1], headers: { link: `<${GH_URL}?page=2>; rel="next"` } },
    { body: [2] },
  ]);
  const step = { url: GH_URL, headers: { Accept: "application/vnd.github+json" }, auth: { type: "basic", username: "u", password: "p" }, paginate: { type: "link" } };

  await handleApiRequest({}, step, noopLogInfo, {});

  assert.equal(calls[1].options.headers.Accept, "application/vnd.github+json");
  assert.equal(calls[1].options.headers.Authorization, calls[0].options.headers.Authorization);
});

test("link pagination refuses a next link on another origin", async (testContext) => {
  const calls = mockFetchPages(testContext, [{ body: [1], headers: { link: '<https://evil.example.com/steal?page=2>; rel="next"' } }]);
  await assert.rejects(
    () => handleApiRequest({}, { url: GH_URL, paginate: { type: "link" } }, noopLogInfo, {}),
    /next link points to another origin \(https:\/\/evil\.example\.com\)/
  );
  assert.equal(calls.length, 1);
});

test("link pagination fails when the next link goes back to an earlier page", async (testContext) => {
  mockFetchPages(testContext, [{ body: [1], headers: { link: `<${GH_URL}>; rel="next"` } }]);
  await assert.rejects(() => handleApiRequest({}, { url: GH_URL, paginate: { type: "link" } }, noopLogInfo, {}), /already requested/);
});

test("link pagination with itemsPath and stopPath", async (testContext) => {
  mockFetchPages(testContext, [{ body: { values: [1], isLastPage: true }, headers: { link: `<${GH_URL}?page=2>; rel="next"` } }]);
  const context = {};
  await handleApiRequest({}, { url: GH_URL, storeAs: "r", paginate: { type: "link", itemsPath: "values", stopPath: "isLastPage" } }, noopLogInfo, context);
  assert.equal(context.r.stopReason, "lastPage");
  assert.deepEqual(context.r.items, [1]);
});

test("a list body is required when itemsPath is not set", async (testContext) => {
  mockFetchPages(testContext, [{ body: { issues: [1] } }]);
  await assert.rejects(() => handleApiRequest({}, { url: GH_URL, paginate: { type: "link" } }, noopLogInfo, {}), /page 1 response body is not a list/);
});

test("a missing or non-list itemsPath fails the step", async (testContext) => {
  mockFetchPages(testContext, [{ body: { issues: "nope" } }]);
  await assert.rejects(
    () => handleApiRequest({}, { url: GH_URL, paginate: { type: "link", itemsPath: "issues" } }, noopLogInfo, {}),
    /page 1 has no list at itemsPath "issues"/
  );
});

test("a non-JSON page fails the step", async (testContext) => {
  mockFetchPages(testContext, [{ body: "<html>", json: false }]);
  await assert.rejects(() => handleApiRequest({}, { url: GH_URL, paginate: { type: "link" } }, noopLogInfo, {}), /page 1 response is not JSON/);
});

test("an HTTP error mid-pagination fails the step without ignoreHttpErrors", async (testContext) => {
  mockFetchPages(testContext, [{ body: [1], headers: { link: `<${GH_URL}?page=2>; rel="next"` } }, { status: 500, body: { error: "boom" } }]);
  await assert.rejects(
    () => handleApiRequest({}, { url: GH_URL, storeAs: "r", paginate: { type: "link" } }, noopLogInfo, {}),
    /API request failed with status 500/
  );
});

test("with ignoreHttpErrors an HTTP error stops and keeps the items collected so far", async (testContext) => {
  mockFetchPages(testContext, [{ body: [1, 2], headers: { link: `<${GH_URL}?page=2>; rel="next"` } }, { status: 429, body: { message: "rate limited" } }]);
  const context = {};

  await handleApiRequest({}, { url: GH_URL, storeAs: "r", ignoreHttpErrors: true, paginate: { type: "link" } }, noopLogInfo, context);

  assert.deepEqual(context.r.items, [1, 2]);
  assert.equal(context.r.stopReason, "httpError");
  assert.equal(context.r.status, 429);
  assert.deepEqual(context.r.body, { message: "rate limited" });
  assert.equal(context.r.pageCount, 2);
});

test("secret and secretPaths are applied to every page body", async (testContext) => {
  mockFetchPages(testContext, [
    { body: { issues: [{ token: "first-page-secret" }], nextPageToken: "t1" } },
    { body: { issues: [{ token: "second-page-secret" }] } },
  ]);
  const step = {
    url: GH_URL,
    secret: true,
    secretPaths: ["issues.0.token"],
    paginate: { tokenPath: "nextPageToken", tokenParam: "nextPageToken", itemsPath: "issues" },
  };

  await handleApiRequest({}, step, noopLogInfo, {});

  assert.equal(redactSecrets("first-page-secret second-page-secret"), "*** ***");
});
