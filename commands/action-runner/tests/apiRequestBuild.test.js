"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { buildRequestBody, encodeFormBody, hasFormEntries } = require("../handlers/apiRequestBuild");
const { handleApiRequest } = require("../handlers/apiRequestHandler");
const { isNotRetryable } = require("../stepRetry");
const { mockFetchPages } = require("./apiPaginationMocks");
const { normalizeSteps } = require("../normalizeSteps");
const { runSteps } = require("../runSteps");

const noopLogInfo = () => {};

test("encodeFormBody url-encodes text, numbers, booleans and repeats array keys", () => {
  const encoded = encodeFormBody({ grant_type: "refresh_token", note: "a b&c=d/é", count: 3, keep: false, scope: ["read", "write"] });

  assert.strictEqual(encoded, "grant_type=refresh_token&note=a+b%26c%3Dd%2F%C3%A9&count=3&keep=false&scope=read&scope=write");
  const decoded = new URLSearchParams(encoded);
  assert.strictEqual(decoded.get("note"), "a b&c=d/é");
  assert.deepStrictEqual(decoded.getAll("scope"), ["read", "write"]);
});

test("encodeFormBody rejects objects and nested values as not retryable", () => {
  for (const value of [{ nested: 1 }, null, [{ a: 1 }], [["x"]]]) {
    let thrown;
    try {
      encodeFormBody({ field: value });
    } catch (error) {
      thrown = error;
    }
    assert.ok(thrown, `expected ${JSON.stringify(value)} to be rejected`);
    assert.match(thrown.message, /"form\.field" must be a string, number, boolean or a list of them/);
    assert.ok(isNotRetryable(thrown));
  }
});

test("hasFormEntries treats an empty or non-object form as not set", () => {
  assert.strictEqual(hasFormEntries({ form: { a: "1" } }), true);
  assert.strictEqual(hasFormEntries({ form: {} }), false);
  assert.strictEqual(hasFormEntries({}), false);
  assert.strictEqual(hasFormEntries({ form: ["a"] }), false);
});

test("buildRequestBody sets the form content type only when none is set (any casing)", () => {
  const defaultHeaders = {};
  assert.strictEqual(buildRequestBody({ form: { a: "1" } }, defaultHeaders), "a=1");
  assert.deepStrictEqual(defaultHeaders, { "Content-Type": "application/x-www-form-urlencoded" });

  const customHeaders = { "content-TYPE": "application/x-www-form-urlencoded; charset=UTF-8" };
  buildRequestBody({ form: { a: "1" } }, customHeaders);
  assert.deepStrictEqual(customHeaders, { "content-TYPE": "application/x-www-form-urlencoded; charset=UTF-8" });
});

test("buildRequestBody falls back to body when form is empty", () => {
  const headers = {};
  assert.strictEqual(buildRequestBody({ form: {}, body: { a: 1 } }, headers), '{"a":1}');
  assert.strictEqual(headers["Content-Type"], "application/json");
});

test("apiRequest sends form fields as a form-encoded POST body", async (testContext) => {
  const calls = mockFetchPages(testContext, [{ body: { access_token: "abc12345" } }]);
  const runtimeContext = {};

  await handleApiRequest(
    {},
    {
      method: "POST",
      url: "https://oauth.test/token",
      form: { client_id: "id", client_secret: "s3cr3t", grant_type: "refresh_token" },
      storeAs: "auth",
    },
    noopLogInfo,
    runtimeContext
  );

  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].options.method, "POST");
  assert.strictEqual(calls[0].options.body, "client_id=id&client_secret=s3cr3t&grant_type=refresh_token");
  assert.strictEqual(calls[0].options.headers["Content-Type"], "application/x-www-form-urlencoded");
  assert.deepStrictEqual(runtimeContext.auth.body, { access_token: "abc12345" });
  assert.strictEqual("saved" in runtimeContext.auth, false, "plain requests keep the { status, headers, body } shape");
});

test("apiRequest sends the form on every page when paginating in query mode", async (testContext) => {
  const calls = mockFetchPages(testContext, [
    { body: { items: [1], next: "p2" } },
    { body: { items: [2] } },
  ]);
  const runtimeContext = {};

  await handleApiRequest(
    {},
    {
      method: "POST",
      url: "https://api.test/search",
      form: { q: "open" },
      storeAs: "result",
      paginate: { tokenPath: "next", tokenParam: "page", itemsPath: "items" },
    },
    noopLogInfo,
    runtimeContext
  );

  assert.strictEqual(calls.length, 2);
  assert.ok(calls.every((call) => call.options.body === "q=open"));
  assert.match(String(calls[1].url), /page=p2/);
  assert.deepStrictEqual(runtimeContext.result.items, [1, 2]);
});

function captureThrow(run) {
  try {
    run();
  } catch (error) {
    return error;
  }
  return assert.fail("expected an error");
}

test("buildRequestBody rejects a form that resolved to a non-object, as not retryable", () => {
  for (const resolved of ["grant_type=x", ["a"], null, 5]) {
    const error = captureThrow(() => buildRequestBody({ form: resolved }, {}));
    assert.match(error.message, /\[Action Runner\] apiRequest form: "form" must resolve to an object of fields/);
    assert.ok(isNotRetryable(error));
  }
});

test("buildRequestBody rejects a resolved Content-Type that isn't form-encoded", () => {
  const error = captureThrow(() => buildRequestBody({ form: { a: "1" } }, { "Content-Type": "text/plain" }));
  assert.match(error.message, /but headers set Content-Type to "text\/plain"/);
  assert.ok(isNotRetryable(error));
  assert.strictEqual(buildRequestBody({ form: {}, body: { a: 1 } }, { "Content-Type": "application/json" }), '{"a":1}');
});

test("a form placeholder is resolved from context when the step runs", async (testContext) => {
  const calls = mockFetchPages(testContext, [{ body: { ok: true } }]);
  const steps = normalizeSteps(
    { steps: [{ action: "apiRequest", method: "POST", url: "https://oauth.test/token", form: "{{context.oauthForm}}" }] },
    "form-placeholder"
  );

  await runSteps({}, steps, noopLogInfo, { oauthForm: { grant_type: "refresh_token", scope: ["a", "b"] } });

  assert.strictEqual(calls[0].options.body, "grant_type=refresh_token&scope=a&scope=b");
  assert.strictEqual(calls[0].options.headers["Content-Type"], "application/x-www-form-urlencoded");
});

test("a templated Content-Type passes at load and fails when it resolves to another type", async (testContext) => {
  const calls = mockFetchPages(testContext, [{ body: {} }]);
  const steps = normalizeSteps(
    {
      steps: [
        {
          action: "apiRequest",
          method: "POST",
          url: "https://oauth.test/token",
          headers: { "Content-Type": "{{context.contentType}}" },
          form: { a: "1" },
          retry: { times: 2, delayMs: 1 },
        },
      ],
    },
    "form-content-type"
  );

  await assert.rejects(runSteps({}, steps, noopLogInfo, { contentType: "text/plain" }), /but headers set Content-Type to "text\/plain"/);
  assert.strictEqual(calls.length, 0, "not retried and nothing sent");
});
