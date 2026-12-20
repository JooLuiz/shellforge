"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { handleCreateDir } = require("../handlers/createDirHandler");
const { handleDeletePath, resolveDeleteTarget } = require("../handlers/deletePathHandler");
const { withTempDir, writeTree, collectLogs } = require("./pathStepTestUtils");

const isNotRetryable = (error) => error.retryable === false;

test("createDir creates missing parents and stores the absolute path", async () => {
  await withTempDir(async (root) => {
    const target = path.join(root, "a", "b", "c");
    const context = {};
    const { lines, logInfo } = collectLogs();

    await handleCreateDir({}, { path: target, storeAs: "folder" }, logInfo, context);

    assert.equal(fs.statSync(target).isDirectory(), true);
    assert.equal(context.folder, target);
    assert.match(lines[0], /Created folder/);
  });
});

test("createDir accepts an existing folder", async () => {
  await withTempDir(async (root) => {
    const { lines, logInfo } = collectLogs();
    await handleCreateDir({}, { path: root }, logInfo, {});
    assert.match(lines[0], /Folder already exists/);
  });
});

test("createDir over a file fails without retry", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "file.txt": "x" });
    await assert.rejects(
      handleCreateDir({}, { path: path.join(root, "file.txt") }, () => {}, {}),
      (error) => /createDir: can't create/.test(error.message) && error.code === "EEXIST" && isNotRetryable(error)
    );
  });
});

test("createDir rejects a non-string path (e.g. a whole listPaths entry)", async () => {
  await assert.rejects(
    handleCreateDir({}, { path: { path: "C:\\x", name: "x" } }, () => {}, {}),
    (error) => /use its "\.path"/.test(error.message) && isNotRetryable(error)
  );
});

test("deletePath deletes a file and stores the result", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a.txt": "x" });
    const target = path.join(root, "a.txt");
    const context = {};

    await handleDeletePath({}, { path: target, storeAs: "result" }, () => {}, context);

    assert.equal(fs.existsSync(target), false);
    assert.deepEqual(context.result, { path: target, deleted: true, type: "file" });
  });
});

test("deletePath deletes an empty folder without recursive", async () => {
  await withTempDir(async (root) => {
    const target = path.join(root, "empty");
    fs.mkdirSync(target);
    await handleDeletePath({}, { path: target }, () => {}, {});
    assert.equal(fs.existsSync(target), false);
  });
});

test("deletePath refuses a non-empty folder without recursive, and deletes it with recursive", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "cache/x/y.txt": "x" });
    const target = path.join(root, "cache");

    await assert.rejects(
      handleDeletePath({}, { path: target }, () => {}, {}),
      (error) => /folder is not empty.*"recursive": true/.test(error.message) && isNotRetryable(error)
    );
    assert.equal(fs.existsSync(target), true);

    await handleDeletePath({}, { path: target, recursive: true }, () => {}, {});
    assert.equal(fs.existsSync(target), false);
  });
});

test("deletePath fails on a missing path unless optional", async () => {
  await withTempDir(async (root) => {
    const target = path.join(root, "missing", "x");

    await assert.rejects(
      handleDeletePath({}, { path: target }, () => {}, {}),
      (error) => /path not found/.test(error.message) && !isNotRetryable(error)
    );

    const context = {};
    await handleDeletePath({}, { path: target, optional: true, storeAs: "result" }, () => {}, context);
    assert.deepEqual(context.result, { path: target, deleted: false, type: null });
  });
});

test("deletePath removes a junction without touching its target", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "target/keep.txt": "x" });
    const link = path.join(root, "link");
    fs.symlinkSync(path.join(root, "target"), link, "junction");
    const context = {};

    await handleDeletePath({}, { path: link, storeAs: "result" }, () => {}, context);

    assert.equal(fs.existsSync(link), false);
    assert.equal(fs.existsSync(path.join(root, "target", "keep.txt")), true);
    assert.equal(context.result.type, "link");
  });
});

test("deletePath rejects a relative path without retry", async () => {
  await assert.rejects(
    handleDeletePath({}, { path: "relative\\folder" }, () => {}, {}),
    (error) => /must be a full path/.test(error.message) && isNotRetryable(error)
  );
});

test("deletePath rejects a drive-relative path (\\tmp) without retry", { skip: process.platform !== "win32" }, () => {
  for (const target of ["\\tmp", "/tmp", "\\"]) {
    assert.throws(
      () => resolveDeleteTarget(target),
      (error) => /must be a full path with a drive letter/.test(error.message) && isNotRetryable(error)
    );
  }
});

// Checked on resolveDeleteTarget only: never point the real handler at a real protected folder,
// so a bug in the guard can't delete anything.
test("deletePath refuses protected paths before touching them, without retry", () => {
  for (const [target, pattern] of [
    [os.homedir(), /home folder/],
    [path.dirname(os.homedir()), /home folder/],
    [path.parse(process.cwd()).root, /drive or share root/],
  ]) {
    assert.throws(
      () => resolveDeleteTarget(target),
      (error) => pattern.test(error.message) && isNotRetryable(error)
    );
  }
});
