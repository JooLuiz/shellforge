"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { handleCopyPath } = require("../handlers/copyPathHandler");
const { withTempDir, writeTree, collectLogs } = require("./pathStepTestUtils");

const isNotRetryable = (error) => error.retryable === false;

test("copyPath copies a file to the exact destination path, creating parents", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "attachments/My-Plan.md": "plan" });
    const to = path.join(root, "workspace", "IMPLEMENTATION_PLAN.md");
    const context = {};

    await handleCopyPath({}, { from: path.join(root, "attachments", "My-Plan.md"), to, storeAs: "copied" }, () => {}, context);

    assert.equal(fs.readFileSync(to, "utf8"), "plan");
    assert.equal(context.copied, to);
  });
});

test("copyPath copies a folder's contents and skips excluded names at any depth", async () => {
  await withTempDir(async (root) => {
    writeTree(root, {
      "repo/src/index.js": "code",
      "repo/node_modules/dep/index.js": "dep",
      "repo/src/node_modules/x.js": "nested",
      "repo/debug.log": "log",
      "repo/.git/HEAD": "ref",
    });
    const to = path.join(root, "copy");
    const { lines, logInfo } = collectLogs();

    await handleCopyPath({}, { from: path.join(root, "repo"), to, exclude: ["node_modules", "*.LOG"] }, logInfo, {});

    assert.equal(fs.readFileSync(path.join(to, "src", "index.js"), "utf8"), "code");
    assert.equal(fs.existsSync(path.join(to, ".git", "HEAD")), true);
    assert.equal(fs.existsSync(path.join(to, "node_modules")), false);
    assert.equal(fs.existsSync(path.join(to, "src", "node_modules")), false);
    assert.equal(fs.existsSync(path.join(to, "debug.log")), false);
    assert.match(lines[0], /skipped 3 excluded entries/);
  });
});

test("copyPath never excludes the source itself", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "node_modules/a.js": "a" });
    const to = path.join(root, "out");
    await handleCopyPath({}, { from: path.join(root, "node_modules"), to, exclude: ["node_modules"] }, () => {}, {});
    assert.equal(fs.existsSync(path.join(to, "a.js")), true);
  });
});

test("copyPath overwrites by default and refuses an existing destination with overwrite false", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "new.txt": "new", "old.txt": "old" });
    const from = path.join(root, "new.txt");
    const to = path.join(root, "old.txt");

    await assert.rejects(
      handleCopyPath({}, { from, to, overwrite: false }, () => {}, {}),
      (error) => /destination already exists/.test(error.message) && isNotRetryable(error)
    );
    assert.equal(fs.readFileSync(to, "utf8"), "old");

    await handleCopyPath({}, { from, to }, () => {}, {});
    assert.equal(fs.readFileSync(to, "utf8"), "new");
  });
});

test("copyPath fails on a missing source (retryable)", async () => {
  await withTempDir(async (root) => {
    await assert.rejects(
      handleCopyPath({}, { from: path.join(root, "missing"), to: path.join(root, "out") }, () => {}, {}),
      (error) => /source not found/.test(error.message) && !isNotRetryable(error)
    );
  });
});

test("copyPath of a file onto an existing folder or a folder into itself fails without retry", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a.txt": "x", "dir/b.txt": "y" });

    await assert.rejects(
      handleCopyPath({}, { from: path.join(root, "a.txt"), to: path.join(root, "dir") }, () => {}, {}),
      (error) => /copyPath: can't copy to/.test(error.message) && isNotRetryable(error)
    );
    await assert.rejects(
      handleCopyPath({}, { from: path.join(root, "dir"), to: path.join(root, "dir", "sub") }, () => {}, {}),
      (error) => error.code === "ERR_FS_CP_EINVAL" && isNotRetryable(error)
    );
  });
});

test("copyPath rejects exclude patterns with separators resolved at run time", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a.txt": "x" });
    await assert.rejects(
      handleCopyPath({}, { from: path.join(root, "a.txt"), to: path.join(root, "b.txt"), exclude: ["x/y"] }, () => {}, {}),
      (error) => /"exclude" must be a list/.test(error.message) && isNotRetryable(error)
    );
    await assert.rejects(
      handleCopyPath({}, { from: path.join(root, "a.txt"), to: path.join(root, "b.txt"), exclude: [" a.txt"] }, () => {}, {}),
      (error) => /surrounding spaces/.test(error.message) && isNotRetryable(error)
    );
  });
});
