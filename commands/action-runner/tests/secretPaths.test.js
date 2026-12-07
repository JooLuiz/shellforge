"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleApiRequest } = require("../handlers/apiRequestHandler");
const { normalizeSteps } = require("../normalizeSteps");
const { redactSecrets, clearSecrets, registerSecretPaths } = require("../secretRegistry");

const noopLogInfo = () => {};
const TOKEN_URL = "https://api.example.com/token";

test.afterEach(() => {
  clearSecrets();
});

function createResponse(body, { status = 200, contentType = "application/json" } = {}) {
  const headersMap = { "content-type": contentType };

  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status >= 400 ? "Bad Request" : "OK",
    headers: {
      get: (name) => headersMap[name.toLowerCase()] ?? null,
      forEach: (callback) =>
        Object.entries(headersMap).forEach(([headerName, headerValue]) => callback(headerValue, headerName)),
    },
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  };
}

async function runApiRequest(testContext, response, stepFields, logInfo = noopLogInfo) {
  testContext.mock.method(globalThis, "fetch", async () => response);
  await handleApiRequest({}, { url: TOKEN_URL, storeAs: "auth", ...stepFields }, logInfo, {});
}

const TOKEN_BODY = {
  status: "success-response",
  token_type: "Bearer-authorization",
  access_token: "access-token-value",
  data: { refresh_token: "refresh-token-value", scope: "read-write-scope" },
};

test("secretPaths masks only the listed fields", async (testContext) => {
  await runApiRequest(testContext, createResponse(TOKEN_BODY), {
    secret: true,
    secretPaths: ["access_token", "data.refresh_token"],
  });

  assert.equal(redactSecrets("access-token-value"), "***");
  assert.equal(redactSecrets("refresh-token-value"), "***");
  assert.equal(redactSecrets("success-response"), "success-response");
  assert.equal(redactSecrets("Bearer-authorization"), "Bearer-authorization");
  assert.equal(redactSecrets("read-write-scope"), "read-write-scope");
});

test("secret: true without secretPaths still masks every body value", async (testContext) => {
  await runApiRequest(testContext, createResponse(TOKEN_BODY), { secret: true });

  assert.equal(redactSecrets("success-response"), "***");
  assert.equal(redactSecrets("access-token-value"), "***");
});

test("an empty secretPaths list masks every body value", async (testContext) => {
  await runApiRequest(testContext, createResponse(TOKEN_BODY), { secret: true, secretPaths: [] });

  assert.equal(redactSecrets("success-response"), "***");
});

test("a listed short scalar is masked as an explicit secret (4+ chars)", async () => {
  registerSecretPaths({ pin: "4821", other: "9999" }, ["pin"]);

  assert.equal(redactSecrets("pin 4821"), "pin ***");
  assert.equal(redactSecrets("9999"), "9999");
});

test("secretPaths supports array indices and object paths", async () => {
  const body = {
    items: [{ token: "first-item-token" }, { token: "second-item-token" }],
    credentials: { key: "credential-key-value", pin: "1234", nested: { secret: "nested-secret-value" } },
  };

  registerSecretPaths(body, ["items.1.token", "credentials"]);

  assert.equal(redactSecrets("second-item-token"), "***");
  assert.equal(redactSecrets("first-item-token"), "first-item-token");
  assert.equal(redactSecrets("credential-key-value"), "***");
  assert.equal(redactSecrets("nested-secret-value"), "***");
  assert.equal(redactSecrets("pin 1234"), "pin 1234");
});

test("inherited properties, array length and booleans are reported as missing", () => {
  const body = { data: { token: "data-token-value" }, items: ["first-item-token"], flag: true };

  const missingPaths = registerSecretPaths(body, ["constructor", "data.toString", "items.length", "flag"]);

  assert.deepEqual(missingPaths, ["constructor", "data.toString", "items.length", "flag"]);
  assert.equal(redactSecrets("data-token-value"), "data-token-value");
});

test("missing paths are skipped and reported by name only", async (testContext) => {
  const logLines = [];

  await runApiRequest(
    testContext,
    createResponse({ access_token: "access-token-value" }),
    { secret: true, secretPaths: ["access_token", "refresh_token"] },
    (line) => logLines.push(line)
  );

  assert.equal(redactSecrets("access-token-value"), "***");
  assert.ok(logLines.some((line) => line.includes("not found") && line.includes("refresh_token")));
});

test("a text body is masked whole when secretPaths is set", async (testContext) => {
  const logLines = [];

  await runApiRequest(
    testContext,
    createResponse("plain-text-token", { contentType: "text/plain" }),
    { secret: true, secretPaths: ["access_token"] },
    (line) => logLines.push(line)
  );

  assert.equal(redactSecrets("plain-text-token"), "***");
  assert.ok(logLines.some((line) => line.includes("not JSON")));
});

test("listed paths are masked before an HTTP error is thrown", async (testContext) => {
  testContext.mock.method(globalThis, "fetch", async () =>
    createResponse({ error: "invalid_grant", access_token: "leaked-token-value" }, { status: 400 })
  );

  await assert.rejects(
    handleApiRequest({}, { url: TOKEN_URL, secret: true, secretPaths: ["access_token"] }, noopLogInfo, {}),
    (error) => {
      assert.equal(redactSecrets(error.message).includes("leaked-token-value"), false);
      assert.equal(redactSecrets(error.message).includes("invalid_grant"), true);
      return true;
    }
  );
});

function normalizeApiStep(stepFields) {
  return normalizeSteps({ steps: [{ action: "apiRequest", url: TOKEN_URL, ...stepFields }] }, "secret-paths");
}

test("normalizeSteps accepts valid secretPaths", () => {
  assert.doesNotThrow(() => normalizeApiStep({ secret: true, secretPaths: ["access_token"] }));
  assert.doesNotThrow(() => normalizeApiStep({ secretPaths: [] }));
});

test("normalizeSteps rejects invalid secretPaths", () => {
  for (const invalidPaths of ["access_token", [""], ["  "], [42]]) {
    assert.throws(
      () => normalizeApiStep({ secret: true, secretPaths: invalidPaths }),
      /"secretPaths" must be an array of non-empty paths/
    );
  }
});

test("normalizeSteps rejects secretPaths without secret: true", () => {
  assert.throws(() => normalizeApiStep({ secretPaths: ["access_token"] }), /"secretPaths" requires "secret": true/);
  assert.throws(
    () => normalizeApiStep({ secret: false, secretPaths: ["access_token"] }),
    /"secretPaths" requires "secret": true/
  );
});

test("normalizeSteps rejects secretPaths on other actions", () => {
  assert.throws(
    () =>
      normalizeSteps(
        { steps: [{ action: "setVariable", source: "x", storeAs: "y", secret: true, secretPaths: ["a"] }] },
        "secret-paths"
      ),
    /"secretPaths" is only supported on apiRequest steps/
  );
});
