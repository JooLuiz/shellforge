"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleApiRequest } = require("../handlers/apiRequestHandler");
const { mockFetchPages } = require("./apiPaginationMocks");

const noopLogInfo = () => {};
const JIRA_URL = "https://jira.example.com/rest/api/3/search/jql";
const JIRA_PAGINATE = { tokenPath: "nextPageToken", tokenParam: "nextPageToken", itemsPath: "issues", stopPath: "isLast" };

function jiraStep(extra = {}) {
  return { url: JIRA_URL, params: { jql: "project = X", maxResults: 2 }, storeAs: "search", paginate: { ...JIRA_PAGINATE }, ...extra };
}

test("token pagination (query) follows nextPageToken and joins items", async (testContext) => {
  const calls = mockFetchPages(testContext, [
    { body: { issues: [{ key: "A-1" }, { key: "A-2" }], nextPageToken: "t1", isLast: false } },
    { body: { issues: [{ key: "A-3" }], nextPageToken: "t2", isLast: false } },
    { body: { issues: [{ key: "A-4" }], isLast: true } },
  ]);
  const context = {};

  await handleApiRequest({}, jiraStep(), noopLogInfo, context);

  assert.equal(calls.length, 3);
  assert.equal(new URL(calls[0].url).searchParams.get("nextPageToken"), null);
  assert.equal(new URL(calls[1].url).searchParams.get("nextPageToken"), "t1");
  assert.equal(new URL(calls[2].url).searchParams.get("nextPageToken"), "t2");
  assert.equal(new URL(calls[2].url).searchParams.get("jql"), "project = X", "original params are kept");
  assert.deepEqual(context.search.items.map((issue) => issue.key), ["A-1", "A-2", "A-3", "A-4"]);
  assert.equal(context.search.pageCount, 3);
  assert.equal(context.search.stopReason, "lastPage");
  assert.equal(context.search.status, 200);
  assert.deepEqual(context.search.body, { issues: [{ key: "A-4" }], isLast: true }, "body is the last page");
  assert.equal(context.search.headers["content-type"], "application/json");
});

test("token pagination stops when the token is missing or empty (noNextPage)", async (testContext) => {
  mockFetchPages(testContext, [{ body: { issues: [1], nextPageToken: "t1" } }, { body: { issues: [2], nextPageToken: "" } }]);
  const context = {};
  await handleApiRequest({}, jiraStep({ paginate: { tokenPath: "nextPageToken", tokenParam: "nextPageToken", itemsPath: "issues" } }), noopLogInfo, context);
  assert.deepEqual(context.search.items, [1, 2]);
  assert.equal(context.search.stopReason, "noNextPage");
});

test("token pagination stops on an empty page (emptyPage)", async (testContext) => {
  const calls = mockFetchPages(testContext, [{ body: { issues: [1], nextPageToken: "t1" } }, { body: { issues: [], nextPageToken: "t2" } }]);
  const context = {};
  await handleApiRequest({}, jiraStep(), noopLogInfo, context);
  assert.equal(calls.length, 2);
  assert.equal(context.search.stopReason, "emptyPage");
  assert.deepEqual(context.search.items, [1]);
});

test("token pagination in body sends the token as a body field (POST)", async (testContext) => {
  const calls = mockFetchPages(testContext, [{ body: { issues: [1], nextPageToken: "abc" } }, { body: { issues: [2] } }]);
  const step = {
    url: JIRA_URL,
    method: "POST",
    body: { jql: "project = X", maxResults: 1 },
    storeAs: "search",
    paginate: { tokenPath: "nextPageToken", tokenParam: "nextPageToken", tokenIn: "body", itemsPath: "issues" },
  };
  const context = {};

  await handleApiRequest({}, step, noopLogInfo, context);

  assert.deepEqual(JSON.parse(calls[0].options.body), { jql: "project = X", maxResults: 1 });
  assert.deepEqual(JSON.parse(calls[1].options.body), { jql: "project = X", maxResults: 1, nextPageToken: "abc" });
  assert.equal(calls[1].url, JIRA_URL, "the URL does not get the token");
  assert.equal(calls[1].options.headers["Content-Type"], "application/json");
  assert.deepEqual(step.body, { jql: "project = X", maxResults: 1 }, "the step body is not changed");
  assert.deepEqual(context.search.items, [1, 2]);
});

test("token at a nested path and a numeric token are supported", async (testContext) => {
  const calls = mockFetchPages(testContext, [{ body: { data: [1], meta: { next: 2 } } }, { body: { data: [2], meta: {} } }]);
  const context = {};
  await handleApiRequest({}, { url: "https://x.test/items", storeAs: "r", paginate: { tokenPath: "meta.next", tokenParam: "page", itemsPath: "data" } }, noopLogInfo, context);
  assert.equal(new URL(calls[1].url).searchParams.get("page"), "2");
  assert.deepEqual(context.r.items, [1, 2]);
});

test("a token that is an object fails the step", async (testContext) => {
  mockFetchPages(testContext, [{ body: { issues: [1], nextPageToken: { a: 1 } } }]);
  await assert.rejects(() => handleApiRequest({}, jiraStep(), noopLogInfo, {}), /token at "nextPageToken" is not a string or number/);
});

test("a repeated token fails the step instead of looping", async (testContext) => {
  mockFetchPages(testContext, [{ body: { issues: [1], nextPageToken: "same" } }, { body: { issues: [2], nextPageToken: "same" } }]);
  await assert.rejects(() => handleApiRequest({}, jiraStep(), noopLogInfo, {}), /already requested/);
});

test("maxPages with onMaxPages fail (default) throws when more pages exist", async (testContext) => {
  const calls = mockFetchPages(testContext, [{ body: { issues: [1], nextPageToken: "t1" } }, { body: { issues: [2], nextPageToken: "t2" } }]);
  const step = jiraStep({ paginate: { ...JIRA_PAGINATE, maxPages: 2 } });
  await assert.rejects(() => handleApiRequest({}, step, noopLogInfo, {}), /reached maxPages \(2\) with more pages available/);
  assert.equal(calls.length, 2);
});

test("maxPages is not an error when the last allowed page is the real last page", async (testContext) => {
  mockFetchPages(testContext, [{ body: { issues: [1], nextPageToken: "t1" } }, { body: { issues: [2], isLast: true } }]);
  const context = {};
  await handleApiRequest({}, jiraStep({ paginate: { ...JIRA_PAGINATE, maxPages: 2 } }), noopLogInfo, context);
  assert.equal(context.search.stopReason, "lastPage");
});

test("maxPages with onMaxPages stop keeps the items and warns", async (testContext) => {
  mockFetchPages(testContext, [{ body: { issues: [1], nextPageToken: "t1" } }, { body: { issues: [2], nextPageToken: "t2" } }]);
  const warnings = [];
  const resources = { actionName: "list", logMessage: (level, actionName, text) => warnings.push({ level, actionName, text }) };
  const context = {};

  await handleApiRequest(resources, jiraStep({ paginate: { ...JIRA_PAGINATE, maxPages: 2, onMaxPages: "stop" } }), noopLogInfo, context);

  assert.deepEqual(context.search.items, [1, 2]);
  assert.equal(context.search.stopReason, "maxPages");
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].level, "warn");
  assert.equal(warnings[0].actionName, "list");
  assert.match(warnings[0].text, /stopped at maxPages \(2\).*2 item\(s\)/);
});

test("maxPages stop falls back to logInfo without a leveled logger", async (testContext) => {
  mockFetchPages(testContext, [{ body: { issues: [1], nextPageToken: "t1" } }]);
  const lines = [];
  await handleApiRequest({}, jiraStep({ paginate: { ...JIRA_PAGINATE, maxPages: 1, onMaxPages: "stop" } }), (line) => lines.push(line), {});
  assert.ok(lines.some((line) => line.startsWith("[warn] paginate stopped at maxPages (1)")));
});

test("each page is logged with its page number", async (testContext) => {
  mockFetchPages(testContext, [{ body: { issues: [1], nextPageToken: "t1" } }, { body: { issues: [2] } }]);
  const lines = [];
  await handleApiRequest({}, jiraStep(), (line) => lines.push(line), {});
  assert.ok(lines.some((line) => line.startsWith("GET ") && line.endsWith("(page 1)")));
  assert.ok(lines.some((line) => line.endsWith("(page 2)")));
  assert.ok(lines.some((line) => line === "Collected 2 item(s) from 2 page(s) (noNextPage)"));
});

test("a step without paginate keeps the { status, headers, body } shape", async (testContext) => {
  mockFetchPages(testContext, [{ body: { issues: [1], nextPageToken: "t1" } }]);
  const context = {};
  await handleApiRequest({}, { url: JIRA_URL, storeAs: "one" }, noopLogInfo, context);
  assert.deepEqual(Object.keys(context.one).sort(), ["body", "headers", "status"]);
});
