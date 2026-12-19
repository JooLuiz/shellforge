"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { handleReadFile } = require("../handlers/readFileHandler");
const { redactSecrets, clearSecrets } = require("../secretRegistry");

function noopLogInfo() {}

async function withTempFile(filename, content, callback) {
  const directoryPath = fs.mkdtempSync(path.join(os.tmpdir(), "action-runner-readfile-"));
  const filePath = path.join(directoryPath, filename);
  fs.writeFileSync(filePath, content, "utf8");

  try {
    await callback(filePath);
  } finally {
    fs.rmSync(directoryPath, { recursive: true, force: true });
  }
}

function buildMissingPath() {
  return path.join(os.tmpdir(), `action-runner-missing-${Date.now()}-${Math.random()}.txt`);
}

test("readFile stores text content by default", async () => {
  await withTempFile("note.txt", "hello\nworld", async (filePath) => {
    const runtimeContext = {};
    await handleReadFile({}, { path: filePath, storeAs: "note" }, noopLogInfo, runtimeContext);
    assert.equal(runtimeContext.note, "hello\nworld");
  });
});

test("readFile parses JSON and strips a UTF-8 BOM", async () => {
  await withTempFile("data.json", '﻿{"keys":["A-1","A-2"]}', async (filePath) => {
    const runtimeContext = {};
    await handleReadFile({}, { path: filePath, format: "json", storeAs: "data" }, noopLogInfo, runtimeContext);
    assert.deepEqual(runtimeContext.data, { keys: ["A-1", "A-2"] });
  });
});

test("readFile splits lines and drops blank ones", async () => {
  await withTempFile("list.txt", "one\r\n\r\n two \r\n", async (filePath) => {
    const runtimeContext = {};
    await handleReadFile({}, { path: filePath, format: "lines", storeAs: "list" }, noopLogInfo, runtimeContext);
    assert.deepEqual(runtimeContext.list, ["one", "two"]);
  });
});

test("readFile fails on invalid JSON without echoing the content", async () => {
  await withTempFile("bad.json", "not json secret-content", async (filePath) => {
    await assert.rejects(
      handleReadFile({}, { path: filePath, format: "json", storeAs: "data" }, noopLogInfo, {}),
      (error) => {
        assert.ok(error.message.includes(`readFile: ${filePath} is not valid JSON`));
        assert.doesNotMatch(error.message, /secret-content/);
        return true;
      }
    );
  });
});

test("readFile throws when the file is missing", async () => {
  await assert.rejects(
    handleReadFile({}, { path: buildMissingPath(), storeAs: "x" }, noopLogInfo, {}),
    /readFile: file not found/
  );
});

test("readFile with optional: true stores null when the file is missing", async () => {
  const runtimeContext = {};
  await handleReadFile({}, { path: buildMissingPath(), storeAs: "x", optional: true }, noopLogInfo, runtimeContext);
  assert.ok("x" in runtimeContext);
  assert.equal(runtimeContext.x, null);
});

test("readFile fails on a directory even when optional", async () => {
  const directoryPath = fs.mkdtempSync(path.join(os.tmpdir(), "action-runner-readdir-"));
  try {
    await assert.rejects(
      handleReadFile({}, { path: directoryPath, storeAs: "x", optional: true }, noopLogInfo, {}),
      (error) => {
        assert.match(error.message, /readFile: cannot read .*EISDIR/);
        assert.equal(error.cause?.code, "EISDIR");
        return true;
      }
    );
  } finally {
    fs.rmSync(directoryPath, { recursive: true, force: true });
  }
});

test("readFile resolves a relative path against the working directory", async () => {
  await withTempFile("relative.txt", "relative content", async (filePath) => {
    const runtimeContext = {};
    const relativePath = path.relative(process.cwd(), filePath);
    await handleReadFile({}, { path: relativePath, storeAs: "content" }, noopLogInfo, runtimeContext);
    assert.equal(runtimeContext.content, "relative content");
  });
});

test("readFile logs never include the content", async () => {
  await withTempFile("plain.txt", "visible-only-in-context", async (filePath) => {
    const logs = [];
    await handleReadFile({}, { path: filePath, storeAs: "c" }, (message) => logs.push(message), {});
    assert.ok(logs.length > 0);
    assert.ok(logs.every((message) => !message.includes("visible-only-in-context")));
  });
});

test("readFile with secret: true masks a short text secret without its trailing newline", async () => {
  await withTempFile("token.txt", "abc1234\n", async (filePath) => {
    try {
      await handleReadFile({}, { path: filePath, storeAs: "token", secret: true }, noopLogInfo, {});
      assert.doesNotMatch(redactSecrets("token=abc1234"), /abc1234/);
    } finally {
      clearSecrets();
    }
  });
});

test("readFile with secret: true does not mask short lines one by one in lines format", async () => {
  await withTempFile("pin.txt", "P4ss12\r\nQ5rt34\r\n", async (filePath) => {
    try {
      await handleReadFile({}, { path: filePath, format: "lines", storeAs: "pins", secret: true }, noopLogInfo, {});
      const redacted = redactSecrets("pin=P4ss12 other=Q5rt34");
      assert.match(redacted, /P4ss12/);
      assert.match(redacted, /Q5rt34/);
      assert.doesNotMatch(redactSecrets("all=P4ss12\r\nQ5rt34"), /P4ss12|Q5rt34/);
    } finally {
      clearSecrets();
    }
  });
});

test("readFile with secret: true masks lines of 8+ chars in lines format", async () => {
  await withTempFile("lines.txt", "line-secret-one\nline-secret-two\n", async (filePath) => {
    try {
      await handleReadFile({}, { path: filePath, format: "lines", storeAs: "list", secret: true }, noopLogInfo, {});
      assert.doesNotMatch(redactSecrets("a=line-secret-one b=line-secret-two"), /line-secret-one|line-secret-two/);
    } finally {
      clearSecrets();
    }
  });
});

test("readFile strips a UTF-8 BOM when decoding as latin1", async () => {
  const directoryPath = fs.mkdtempSync(path.join(os.tmpdir(), "action-runner-latin1-"));
  const filePath = path.join(directoryPath, "data.json");
  fs.writeFileSync(filePath, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('{"a":1}')]));

  try {
    const runtimeContext = {};
    await handleReadFile(
      {},
      { path: filePath, format: "json", encoding: "latin1", storeAs: "data" },
      noopLogInfo,
      runtimeContext
    );
    assert.deepEqual(runtimeContext.data, { a: 1 });
  } finally {
    fs.rmSync(directoryPath, { recursive: true, force: true });
  }
});

test("readFile with secret: true masks its JSON values in later logs", async () => {
  await withTempFile("token.json", '{"access_token":"file-secret-token-value"}', async (filePath) => {
    try {
      await handleReadFile(
        {},
        { path: filePath, format: "json", storeAs: "token", secret: true },
        noopLogInfo,
        {}
      );
      assert.doesNotMatch(redactSecrets("token=file-secret-token-value"), /file-secret-token-value/);
    } finally {
      clearSecrets();
    }
  });
});
