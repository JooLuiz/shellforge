"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { handleApiRequest } = require("../handlers/apiRequestHandler");
const { normalizeSteps } = require("../normalizeSteps");
const { runSteps } = require("../runSteps");
const { isNotRetryable } = require("../stepRetry");
const { redactSecrets, clearSecrets } = require("../secretRegistry");

const noopLogInfo = () => {};

function makeTempDir(testContext) {
  const directoryPath = fs.mkdtempSync(path.join(os.tmpdir(), "sf-save-errors-"));
  testContext.after(() => fs.rmSync(directoryPath, { recursive: true, force: true }));
  return directoryPath;
}

function mockFetch(testContext, createResponse) {
  const calls = [];
  testContext.mock.method(globalThis, "fetch", async (url) => {
    calls.push(url);
    return createResponse();
  });
  return calls;
}

async function captureError(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return assert.fail("expected the request to fail");
}

test("a folder path through an existing file fails with the saveTo prefix and is not retried", async (testContext) => {
  const directoryPath = makeTempDir(testContext);
  const blockingFile = path.join(directoryPath, "report.txt");
  fs.writeFileSync(blockingFile, "not a folder");
  mockFetch(testContext, () => new Response("data", { status: 200 }));

  const error = await captureError(
    handleApiRequest({}, { url: "https://files.test/a", saveToDir: path.join(blockingFile, "attachments"), fileName: "a.bin" }, noopLogInfo, {})
  );

  assert.match(error.message, /^\[Action Runner\] apiRequest saveTo: can't write ".*a\.bin": /);
  assert.ok(["ENOTDIR", "EEXIST"].includes(error.code), `unexpected code ${error.code}`);
  assert.ok(isNotRetryable(error));
  assert.ok(error.cause, "keeps the original error as cause");
});

test("with retry, a permanent file error makes only one request", async (testContext) => {
  const directoryPath = makeTempDir(testContext);
  const blockingFile = path.join(directoryPath, "blocker");
  fs.writeFileSync(blockingFile, "x");
  const calls = mockFetch(testContext, () => new Response("data", { status: 200 }));
  const steps = normalizeSteps(
    { steps: [{ action: "apiRequest", url: "https://files.test/a", saveTo: path.join(blockingFile, "out.bin"), retry: { times: 2, delayMs: 1 } }] },
    "save-retry"
  );

  await assert.rejects(runSteps({}, steps, noopLogInfo, {}), /apiRequest saveTo: can't write/);
  assert.strictEqual(calls.length, 1);
});

test("a permission error on rename stays retryable, is prefixed and removes the .part file", async (testContext) => {
  const directoryPath = makeTempDir(testContext);
  const targetPath = path.join(directoryPath, "locked.bin");
  mockFetch(testContext, () => new Response("data", { status: 200 }));
  testContext.mock.method(fs, "renameSync", (from, to) => {
    const error = new Error(`EPERM: operation not permitted, rename '${from}' -> '${to}'`);
    error.code = "EPERM";
    error.path = from;
    throw error;
  });

  const error = await captureError(handleApiRequest({}, { url: "https://files.test/a", saveTo: targetPath }, noopLogInfo, {}));

  assert.match(error.message, /apiRequest saveTo: can't write ".*locked\.bin": EPERM/);
  assert.strictEqual(error.code, "EPERM");
  assert.strictEqual(isNotRetryable(error), false);
  assert.deepStrictEqual(fs.readdirSync(directoryPath), []);
});

test("secret and secretPaths mask the stored error body when nothing is saved", async (testContext) => {
  testContext.after(() => clearSecrets());
  const directoryPath = makeTempDir(testContext);
  const targetPath = path.join(directoryPath, "file.bin");
  mockFetch(
    testContext,
    () => new Response('{"error":"unauthorized","token":"leaked-token-123"}', { status: 401, headers: { "content-type": "application/json" } })
  );
  const runtimeContext = {};

  await handleApiRequest(
    {},
    { url: "https://files.test/a", saveTo: targetPath, ignoreHttpErrors: true, secret: true, secretPaths: ["token"], storeAs: "download" },
    noopLogInfo,
    runtimeContext
  );

  assert.strictEqual(runtimeContext.download.saved, false);
  assert.strictEqual(runtimeContext.download.body.token, "leaked-token-123");
  assert.strictEqual(redactSecrets("got leaked-token-123"), "got ***");
  assert.strictEqual(redactSecrets("unauthorized"), "unauthorized", "only the listed path is masked");
  assert.strictEqual(fs.existsSync(targetPath), false);
});
