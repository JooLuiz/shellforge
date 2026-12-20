"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { handleApiRequest } = require("../handlers/apiRequestHandler");
const { findFileNameIssue, resolveSaveTarget } = require("../handlers/apiSaveTo");
const { isNotRetryable } = require("../stepRetry");

const noopLogInfo = () => {};
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0x10, 0x80]);

function makeTempDir(testContext) {
  const directoryPath = fs.mkdtempSync(path.join(os.tmpdir(), "sf-save-to-"));
  testContext.after(() => fs.rmSync(directoryPath, { recursive: true, force: true }));
  return directoryPath;
}

function mockFetch(testContext, createResponse) {
  const calls = [];
  testContext.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    return createResponse();
  });
  return calls;
}

function listPartFiles(directoryPath) {
  return fs.readdirSync(directoryPath).filter((name) => name.endsWith(".part"));
}

async function captureError(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  assert.fail("expected the request to fail");
}

test("saveTo streams binary bytes into a new folder and stores path, bytes and saved", async (testContext) => {
  const directoryPath = makeTempDir(testContext);
  const targetPath = path.join(directoryPath, "nested", "deeper", "image.png");
  mockFetch(testContext, () => new Response(PNG_BYTES, { status: 200, headers: { "content-type": "image/png" } }));
  const runtimeContext = {};
  const logs = [];

  await handleApiRequest({}, { url: "https://files.test/image", saveTo: targetPath, storeAs: "download" }, (text) => logs.push(text), runtimeContext);

  assert.deepStrictEqual(fs.readFileSync(targetPath), PNG_BYTES);
  assert.deepStrictEqual(runtimeContext.download, {
    status: 200,
    headers: { "content-type": "image/png" },
    body: null,
    path: targetPath,
    bytes: PNG_BYTES.length,
    saved: true,
  });
  assert.ok(logs.includes(`Saved ${PNG_BYTES.length} bytes to ${targetPath}`));
  assert.deepStrictEqual(listPartFiles(path.dirname(targetPath)), []);
});

test("saveTo overwrites an existing file and leaves no .part file", async (testContext) => {
  const directoryPath = makeTempDir(testContext);
  const targetPath = path.join(directoryPath, "report.txt");
  fs.writeFileSync(targetPath, "old content that is longer");
  mockFetch(testContext, () => new Response("new", { status: 200 }));

  await handleApiRequest({}, { url: "https://files.test/report", saveTo: targetPath }, noopLogInfo, {});

  assert.strictEqual(fs.readFileSync(targetPath, "utf8"), "new");
  assert.deepStrictEqual(listPartFiles(directoryPath), []);
});

test("saveTo writes an empty file for a response without a body", async (testContext) => {
  const directoryPath = makeTempDir(testContext);
  const targetPath = path.join(directoryPath, "empty.bin");
  mockFetch(testContext, () => new Response(null, { status: 204 }));
  const runtimeContext = {};

  await handleApiRequest({}, { url: "https://files.test/empty", saveTo: targetPath, storeAs: "download" }, noopLogInfo, runtimeContext);

  assert.strictEqual(fs.readFileSync(targetPath).length, 0);
  assert.strictEqual(runtimeContext.download.bytes, 0);
  assert.strictEqual(runtimeContext.download.saved, true);
});

test("a failed download removes the .part file and keeps the existing target", async (testContext) => {
  const directoryPath = makeTempDir(testContext);
  const targetPath = path.join(directoryPath, "keep.txt");
  fs.writeFileSync(targetPath, "previous");
  mockFetch(testContext, () => {
    const failingStream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("partial"));
        controller.error(new Error("connection reset"));
      },
    });
    return new Response(failingStream, { status: 200 });
  });

  const error = await captureError(handleApiRequest({}, { url: "https://files.test/keep", saveTo: targetPath }, noopLogInfo, {}));

  assert.match(error.message, /connection reset/);
  assert.strictEqual(isNotRetryable(error), false, "network errors can be retried");
  assert.strictEqual(fs.readFileSync(targetPath, "utf8"), "previous");
  assert.deepStrictEqual(listPartFiles(directoryPath), []);
});

test("saveToDir saves a 255-character file name through a short .part file", async (testContext) => {
  const directoryPath = makeTempDir(testContext);
  const fileName = `${"n".repeat(251)}.bin`;
  const partPaths = [];
  const createWriteStream = fs.createWriteStream;
  testContext.mock.method(fs, "createWriteStream", (filePath, ...rest) => {
    partPaths.push(filePath);
    return createWriteStream(filePath, ...rest);
  });
  mockFetch(testContext, () => new Response("long", { status: 200 }));
  const step = { url: "https://files.test/long", saveToDir: directoryPath, fileName, storeAs: "download" };
  const runtimeContext = {};

  await handleApiRequest({}, step, noopLogInfo, runtimeContext);

  assert.strictEqual(fs.readFileSync(path.join(directoryPath, fileName), "utf8"), "long");
  assert.strictEqual(partPaths.length, 1);
  assert.strictEqual(path.dirname(partPaths[0]), directoryPath);
  assert.match(path.basename(partPaths[0]), /^\.[0-9a-f]{16}\.part$/);
  assert.deepStrictEqual(listPartFiles(directoryPath), []);
});

test("an HTTP error throws and writes nothing", async (testContext) => {
  const directoryPath = makeTempDir(testContext);
  const targetPath = path.join(directoryPath, "missing.png");
  mockFetch(testContext, () => new Response('{"error":"not found"}', { status: 404, statusText: "Not Found", headers: { "content-type": "application/json" } }));

  const error = await captureError(handleApiRequest({}, { url: "https://files.test/missing", saveTo: targetPath }, noopLogInfo, {}));

  assert.match(error.message, /API request failed with status 404 \(Not Found\)\. Response: \{"error":"not found"\}/);
  assert.strictEqual(fs.existsSync(targetPath), false);
  assert.deepStrictEqual(fs.readdirSync(directoryPath), []);
});

test("ignoreHttpErrors stores the error body with saved false and writes nothing", async (testContext) => {
  const directoryPath = makeTempDir(testContext);
  const targetPath = path.join(directoryPath, "denied.png");
  mockFetch(testContext, () => new Response("denied", { status: 403, headers: { "content-type": "text/plain" } }));
  const runtimeContext = {};

  await handleApiRequest(
    {},
    { url: "https://files.test/denied", saveTo: targetPath, ignoreHttpErrors: true, storeAs: "download" },
    noopLogInfo,
    runtimeContext
  );

  assert.deepStrictEqual(runtimeContext.download, {
    status: 403,
    headers: { "content-type": "text/plain" },
    body: "denied",
    path: targetPath,
    bytes: 0,
    saved: false,
  });
  assert.strictEqual(fs.existsSync(targetPath), false);
});

test("saveToDir with fileName saves inside the folder, also for a numeric name", async (testContext) => {
  const directoryPath = makeTempDir(testContext);
  mockFetch(testContext, () => new Response(PNG_BYTES, { status: 200 }));
  const runtimeContext = {};

  await handleApiRequest({}, { url: "https://files.test/a", saveToDir: directoryPath, fileName: "diagram v2.png", storeAs: "first" }, noopLogInfo, runtimeContext);
  await handleApiRequest({}, { url: "https://files.test/b", saveToDir: directoryPath, fileName: 10042, storeAs: "second" }, noopLogInfo, runtimeContext);

  assert.strictEqual(runtimeContext.first.path, path.join(directoryPath, "diagram v2.png"));
  assert.strictEqual(runtimeContext.second.path, path.join(directoryPath, "10042"));
  assert.deepStrictEqual(fs.readFileSync(path.join(directoryPath, "10042")), PNG_BYTES);
});

test("unsafe file names are rejected as not retryable before any request", async (testContext) => {
  const directoryPath = makeTempDir(testContext);
  const calls = mockFetch(testContext, () => new Response("x", { status: 200 }));
  const unsafeNames = ["../escape.txt", "a/b.txt", "a\\b.txt", "a:b.txt", "C:evil.txt", "CON", "con.txt", "LPT1.log", "CONIN$", "conout$.log", "COM¹.txt", "lpt³", "COM0", "NUL .txt", "trailing.", "trailing ", ".", "..", "bad\u0001name", "what?.txt", ""];

  for (const fileName of unsafeNames) {
    const error = await captureError(
      handleApiRequest({}, { url: "https://files.test/x", saveToDir: directoryPath, fileName }, noopLogInfo, {})
    );
    assert.match(error.message, /\[Action Runner\] apiRequest saveTo:/, `name ${JSON.stringify(fileName)}`);
    assert.ok(isNotRetryable(error), `name ${JSON.stringify(fileName)} must not be retried`);
  }

  assert.strictEqual(calls.length, 0);
  assert.deepStrictEqual(fs.readdirSync(directoryPath), []);
});

test("findFileNameIssue accepts ordinary names", () => {
  for (const fileName of ["report.pdf", "Screenshot 2026-12-01 at 10.15.png", "naïve résumé.docx", ".env.example", "console.log.txt", "a", "COM10.txt", "conin.txt", "nullable.txt"]) {
    assert.strictEqual(findFileNameIssue(fileName), null, fileName);
  }
});

test("a target that is an existing folder is rejected as not retryable", async (testContext) => {
  const directoryPath = makeTempDir(testContext);
  fs.mkdirSync(path.join(directoryPath, "taken"));
  const calls = mockFetch(testContext, () => new Response("x", { status: 200 }));

  const error = await captureError(
    handleApiRequest({}, { url: "https://files.test/x", saveTo: path.join(directoryPath, "taken") }, noopLogInfo, {})
  );

  assert.match(error.message, /is an existing folder/);
  assert.ok(isNotRetryable(error));
  assert.strictEqual(calls.length, 0);
});

test("resolveSaveTarget returns null without a save option and rejects non-text values", () => {
  assert.strictEqual(resolveSaveTarget({ url: "https://x.test" }), null);
  assert.throws(() => resolveSaveTarget({ saveTo: { path: "x" } }), /"saveTo" must resolve to a non-empty path or name/);
  assert.throws(() => resolveSaveTarget({ saveToDir: "  ", fileName: "a.txt" }), /"saveToDir" must resolve/);
});
