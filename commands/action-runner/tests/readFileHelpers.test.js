"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { readFileBufferOrNull, decodeFileBuffer } = require("../handlers/readFileHelpers");
const { handleReadFile } = require("../handlers/readFileHandler");
const { withTempDir, writeTree } = require("./pathStepTestUtils");

test("readFileBufferOrNull returns the bytes of a file", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a.txt": "abc" });
    assert.equal(readFileBufferOrNull(path.join(root, "a.txt")).toString("utf8"), "abc");
  });
});

test("readFileBufferOrNull returns null for a missing file or a path under a file", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a.txt": "abc" });
    assert.equal(readFileBufferOrNull(path.join(root, "missing.txt")), null);
    assert.equal(readFileBufferOrNull(path.join(root, "a.txt", "child")), null);
  });
});

test("readFileBufferOrNull fails with 'cannot read' and EISDIR when the path is a folder", async () => {
  await withTempDir(async (root) => {
    assert.throws(
      () => readFileBufferOrNull(root),
      (error) => error.message === `[Action Runner] readFile: cannot read ${root}: EISDIR` && error.cause.code === "EISDIR"
    );
  });
});

test("readFile on a folder fails even with optional: true and stores nothing", async () => {
  await withTempDir(async (root) => {
    const context = {};
    await assert.rejects(
      handleReadFile({}, { path: root, storeAs: "x", optional: true }, () => {}, context),
      /readFile: cannot read .*: EISDIR/
    );
    assert.equal("x" in context, false);
  });
});

test("readFileBufferOrNull uses the error message when the error has no code", () => {
  const original = fs.readFileSync;
  fs.readFileSync = () => {
    throw new Error("disk exploded");
  };
  try {
    assert.throws(() => readFileBufferOrNull("C:\\x.txt"), {
      message: "[Action Runner] readFile: cannot read C:\\x.txt: disk exploded",
    });
  } finally {
    fs.readFileSync = original;
  }
});

test("decodeFileBuffer strips a UTF-8 BOM only for byte decoders (case-insensitive)", () => {
  const withBom = Buffer.from([0xef, 0xbb, 0xbf, 0x41]);
  assert.equal(decodeFileBuffer(withBom, "latin1"), "A");
  assert.equal(decodeFileBuffer(withBom, "ASCII"), "A");
  assert.equal(decodeFileBuffer(withBom, "utf8"), "\uFEFFA");
  assert.equal(decodeFileBuffer(Buffer.from([0xef, 0xbb]), "latin1"), "\u00ef\u00bb");
  assert.equal(decodeFileBuffer(Buffer.from("plain"), "binary"), "plain");
});
