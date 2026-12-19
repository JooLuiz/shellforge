"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { handleCopyPath } = require("../handlers/copyPathHandler");
const { withTempDir, writeTree, collectLogs } = require("./pathStepTestUtils");

const isNotRetryable = (error) => error.retryable === false;

function makeRepoWithJunction(root) {
  writeTree(root, { "shared/big.bin": "data", "repo/src/index.js": "code" });
  const target = path.join(root, "shared");
  fs.symlinkSync(target, path.join(root, "repo", "linked"), "junction");
  return target;
}

test("copyPath copies a junction inside a folder as a link to the same target", async () => {
  await withTempDir(async (root) => {
    const target = makeRepoWithJunction(root);
    const to = path.join(root, "copy");
    const { lines, logInfo } = collectLogs();

    await handleCopyPath({}, { from: path.join(root, "repo"), to }, logInfo, {});

    const copiedLink = path.join(to, "linked");
    assert.equal(fs.lstatSync(copiedLink).isSymbolicLink(), true);
    assert.equal(path.resolve(fs.readlinkSync(copiedLink)), target);
    assert.equal(fs.readFileSync(path.join(to, "src", "index.js"), "utf8"), "code");
    assert.match(lines[0], /copied 1 link as links/);
  });
});

test("copyPath copies the same folder again over an existing copy (links replaced)", async () => {
  await withTempDir(async (root) => {
    const target = makeRepoWithJunction(root);
    const to = path.join(root, "copy");

    await handleCopyPath({}, { from: path.join(root, "repo"), to }, () => {}, {});
    await handleCopyPath({}, { from: path.join(root, "repo"), to }, () => {}, {});

    assert.equal(path.resolve(fs.readlinkSync(path.join(to, "linked"))), target);
    assert.deepEqual(fs.readdirSync(target), ["big.bin"]);
  });
});

test("copyPath copies a link given as the source as a link", async () => {
  await withTempDir(async (root) => {
    const target = makeRepoWithJunction(root);
    const to = path.join(root, "out", "linked-copy");

    await handleCopyPath({}, { from: path.join(root, "repo", "linked"), to }, () => {}, {});

    assert.equal(fs.lstatSync(to).isSymbolicLink(), true);
    assert.equal(path.resolve(fs.readlinkSync(to)), target);
  });
});

test("copyPath won't replace a real folder in the destination with a link", async () => {
  await withTempDir(async (root) => {
    makeRepoWithJunction(root);
    const to = path.join(root, "copy");
    fs.mkdirSync(path.join(to, "linked"), { recursive: true });

    await assert.rejects(
      handleCopyPath({}, { from: path.join(root, "repo"), to }, () => {}, {}),
      (error) => /can't replace .* with a link/.test(error.message) && isNotRetryable(error)
    );
  });
});

test("copyPath excludes a link by name like any entry", async () => {
  await withTempDir(async (root) => {
    makeRepoWithJunction(root);
    const to = path.join(root, "copy");

    await handleCopyPath({}, { from: path.join(root, "repo"), to, exclude: ["linked"] }, () => {}, {});

    assert.equal(fs.existsSync(path.join(to, "linked")), false);
  });
});
