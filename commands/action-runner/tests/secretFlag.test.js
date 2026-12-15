"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleApiRequest } = require("../handlers/apiRequestHandler");
const { handleSetVariable } = require("../handlers/setVariableHandler");
const { normalizeSteps } = require("../normalizeSteps");
const { redactSecrets, clearSecrets } = require("../secretRegistry");

const noopLogInfo = () => {};

test.afterEach(() => {
  clearSecrets();
});

function createJsonResponse(body) {
  const headersMap = { "content-type": "application/json" };

  return {
    ok: true,
    status: 200,
    statusText: "OK",
    headers: {
      get: (name) => headersMap[name.toLowerCase()] ?? null,
      forEach: (callback) =>
        Object.entries(headersMap).forEach(([headerName, headerValue]) => callback(headerValue, headerName)),
    },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

test("apiRequest with secret: true masks body values but not header values", async (testContext) => {
  testContext.mock.method(globalThis, "fetch", async () =>
    createJsonResponse({ access_token: "api-issued-token" })
  );

  await handleApiRequest(
    {},
    { url: "https://api.example.com/token", storeAs: "tokenResponse", secret: true },
    noopLogInfo,
    {}
  );

  assert.equal(redactSecrets("Bearer api-issued-token"), "Bearer ***");
  assert.equal(redactSecrets("application/json"), "application/json");
});

test("apiRequest without secret leaves body values unmasked", async (testContext) => {
  testContext.mock.method(globalThis, "fetch", async () =>
    createJsonResponse({ access_token: "visible-token" })
  );

  await handleApiRequest({}, { url: "https://api.example.com/token", storeAs: "tokenResponse" }, noopLogInfo, {});

  assert.equal(redactSecrets("visible-token"), "visible-token");
});

test("setVariable with secret: true masks the stored value", async () => {
  const runtimeContext = {};

  await handleSetVariable({}, { source: "copied-secret", storeAs: "copy", secret: true }, noopLogInfo, runtimeContext);

  assert.equal(runtimeContext.copy, "copied-secret");
  assert.equal(redactSecrets("copied-secret"), "***");
});

test("normalizeSteps rejects a non-boolean secret flag", () => {
  assert.throws(
    () => normalizeSteps({ steps: [{ action: "shell", command: "echo ok", secret: "yes" }] }, "secret-flag"),
    /"secret" must be a boolean/
  );
});

test("normalizeSteps rejects secret on unsupported actions", () => {
  assert.throws(
    () => normalizeSteps({ steps: [{ action: "wait", ms: 1, secret: true }] }, "secret-flag"),
    /"secret" is only supported on shell, apiRequest, setVariable, readFile, and transform steps/
  );
});

test("normalizeSteps validates secretEnv as a list of env names", () => {
  const validConfig = { secretEnv: ["JIRA_TOKEN"], steps: [{ action: "wait", ms: 1 }] };
  assert.doesNotThrow(() => normalizeSteps(validConfig, "secret-env"));

  for (const invalidSecretEnv of ["JIRA_TOKEN", [""], [42], {}]) {
    assert.throws(
      () => normalizeSteps({ secretEnv: invalidSecretEnv, steps: [{ action: "wait", ms: 1 }] }, "secret-env"),
      /"secretEnv" must be an array of non-empty env variable names/
    );
  }
});

test("apiRequest with secret: true masks long body values but not short numbers or booleans", async (testContext) => {
  testContext.mock.method(globalThis, "fetch", async () =>
    createJsonResponse({ access_token: "api-issued-token", expires_in: 3600, refreshable: true })
  );

  await handleApiRequest(
    {},
    { url: "https://api.example.com/token", storeAs: "tokenResponse", secret: true },
    noopLogInfo,
    {}
  );

  assert.equal(
    redactSecrets("token=api-issued-token waited 3600ms refreshable=true"),
    "token=*** waited 3600ms refreshable=true"
  );
});
