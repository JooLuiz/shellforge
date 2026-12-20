"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { copyLinkEntry } = require("../handlers/copyLinks");
const { handleCopyPath } = require("../handlers/copyPathHandler");
const { normalizeSteps } = require("../normalizeSteps");
const { runSteps } = require("../runSteps");
const { withTempDir, writeTree } = require("./pathStepTestUtils");

const isNotRetryable = (error) => error.retryable === false;

function fsError(code) {
  const error = new Error(`${code}: simulated`);
  error.code = code;
  return error;
}

/** Records symlinkSync calls instead of creating links. */
function captureSymlinks(testContext) {
  const calls = [];
  testContext.mock.method(fs, "symlinkSync", (target, destPath, type) => calls.push({ target, destPath, type }));
  return calls;
}

/** root/target (folder), root/source (junction to it) and root/other (folder). */
function makeJunction(root) {
  writeTree(root, { "target/a.txt": "a", "other/b.txt": "b" });
  const target = path.join(root, "target");
  const source = path.join(root, "source");
  fs.symlinkSync(target, source, "junction");
  return { target, source, other: path.join(root, "other") };
}

/**
 * A junction whose target folder was removed: copyLinkEntry recreates it as a file symlink.
 * Creating it needs no Developer Mode, unlike a real file symlink.
 */
function makeBrokenLink(folder, name) {
  const source = path.join(folder, name);
  const missingTarget = path.join(folder, `${name}-missing-target`);
  fs.mkdirSync(missingTarget, { recursive: true });
  fs.symlinkSync(missingTarget, source, "junction");
  fs.rmdirSync(missingTarget);
  return source;
}

const SYMLINK_HINT = /permission denied \(symlinks need Developer Mode or admin rights on Windows, or the folder isn't writable/;

function mockSymlinkEperm(testContext) {
  return testContext.mock.method(fs, "symlinkSync", () => {
    throw fsError("EPERM");
  });
}

test("copyLinkEntry keeps an existing link when overwrite is false", async () => {
  await withTempDir(async (root) => {
    const { source, other } = makeJunction(root);
    const dest = path.join(root, "dest");
    fs.symlinkSync(other, dest, "junction");

    assert.equal(copyLinkEntry(source, dest, false), false);
    assert.equal(path.resolve(fs.readlinkSync(dest)), other);
  });
});

test("copyLinkEntry replaces an existing link when overwrite is true", async () => {
  await withTempDir(async (root) => {
    const { target, source, other } = makeJunction(root);
    const dest = path.join(root, "dest");
    fs.symlinkSync(other, dest, "junction");

    assert.equal(copyLinkEntry(source, dest, true), true);
    assert.equal(path.resolve(fs.readlinkSync(dest)), target);
    assert.deepEqual(fs.readdirSync(other), ["b.txt"], "the old link's target is untouched");
  });
});

test("copyLinkEntry refuses to replace a real file or folder with a link", async () => {
  await withTempDir(async (root) => {
    const { source } = makeJunction(root);
    writeTree(root, { "real-file.txt": "keep", "real-dir/c.txt": "keep" });

    for (const name of ["real-file.txt", "real-dir"]) {
      assert.throws(
        () => copyLinkEntry(source, path.join(root, name), true),
        (error) => /can't replace .* with a link: it is a file or folder/.test(error.message) && isNotRetryable(error)
      );
    }
    assert.equal(fs.readFileSync(path.join(root, "real-file.txt"), "utf8"), "keep");
  });
});

test("copyLinkEntry recreates a folder link with an absolute target as a junction", async (testContext) => {
  await withTempDir(async (root) => {
    const { target, source } = makeJunction(root);
    const calls = captureSymlinks(testContext);

    copyLinkEntry(source, path.join(root, "dest"), true);

    assert.equal(calls.length, 1);
    assert.equal(calls[0].type, "junction");
    assert.equal(path.resolve(calls[0].target), target);
  });
});

test("copyLinkEntry recreates a folder link with a relative target as a dir symlink", async (testContext) => {
  await withTempDir(async (root) => {
    writeTree(root, { "target/a.txt": "a" });
    const source = path.join(root, "source");
    testContext.mock.method(fs, "readlinkSync", () => "target");
    testContext.mock.method(fs, "statSync", () => ({ isDirectory: () => true }));
    const calls = captureSymlinks(testContext);

    copyLinkEntry(source, path.join(root, "dest"), true);

    assert.deepEqual(calls.map(({ target, type }) => ({ target, type })), [{ target: "target", type: "dir" }]);
  });
});

test("copyLinkEntry recreates a broken link as a file symlink", async (testContext) => {
  await withTempDir(async (root) => {
    const source = makeBrokenLink(root, "broken");
    const calls = captureSymlinks(testContext);

    copyLinkEntry(source, path.join(root, "dest"), true);

    assert.equal(calls.length, 1);
    assert.equal(calls[0].type, "file");
  });
});

test("copyLinkEntry turns a file symlink EPERM into a not-retryable error with a hint", async (testContext) => {
  await withTempDir(async (root) => {
    const source = makeBrokenLink(root, "broken");
    const dest = path.join(root, "dest");
    mockSymlinkEperm(testContext);

    assert.throws(
      () => copyLinkEntry(source, dest, true),
      (error) =>
        error.message ===
          `[Action Runner] copyPath: can't create link "${dest}": permission denied (symlinks need Developer Mode or admin rights on Windows, or the folder isn't writable; or add the link's name to "exclude")` &&
        isNotRetryable(error)
    );
  });
});

test("copyLinkEntry passes other symlink errors through", async (testContext) => {
  await withTempDir(async (root) => {
    const { source } = makeJunction(root);
    testContext.mock.method(fs, "symlinkSync", () => {
      throw fsError("EEXIST");
    });

    assert.throws(() => copyLinkEntry(source, path.join(root, "dest"), true), (error) => error.code === "EEXIST");
  });
});

test("copyLinkEntry passes errors reading the destination through", async (testContext) => {
  testContext.mock.method(fs, "lstatSync", () => {
    throw fsError("EACCES");
  });

  assert.throws(() => copyLinkEntry("C:\\src", "C:\\dest", true), (error) => error.code === "EACCES");
});

test("copyLinkEntry gives the hint for a folder symlink EPERM", async (testContext) => {
  await withTempDir(async (root) => {
    testContext.mock.method(fs, "readlinkSync", () => "target");
    testContext.mock.method(fs, "statSync", () => ({ isDirectory: () => true }));
    mockSymlinkEperm(testContext);

    assert.throws(
      () => copyLinkEntry(path.join(root, "source"), path.join(root, "dest"), true),
      (error) => SYMLINK_HINT.test(error.message) && isNotRetryable(error)
    );
  });
});

test("copyLinkEntry passes a junction EPERM through unchanged", async (testContext) => {
  await withTempDir(async (root) => {
    const { source } = makeJunction(root);
    const eperm = fsError("EPERM");
    testContext.mock.method(fs, "symlinkSync", () => {
      throw eperm;
    });

    assert.throws(() => copyLinkEntry(source, path.join(root, "dest"), true), (error) => error === eperm);
  });
});

test("copyPath with retry fails once on file symlink EPERM", async (testContext) => {
  await withTempDir(async (root) => {
    const source = makeBrokenLink(root, "broken");
    const symlinkMock = mockSymlinkEperm(testContext);
    const steps = normalizeSteps(
      { steps: [{ action: "copyPath", from: source, to: path.join(root, "copy"), retry: { times: 2, delayMs: 1 } }] },
      "copy-link-eperm"
    );

    await assert.rejects(runSteps({}, steps, () => {}, {}), SYMLINK_HINT);
    assert.equal(symlinkMock.mock.callCount(), 1);
  });
});

test("copyPath with retry retries a junction EPERM without the hint", async (testContext) => {
  await withTempDir(async (root) => {
    const { source } = makeJunction(root);
    const symlinkMock = mockSymlinkEperm(testContext);
    const steps = normalizeSteps(
      { steps: [{ action: "copyPath", from: source, to: path.join(root, "copy"), retry: { times: 2, delayMs: 1 } }] },
      "copy-junction-eperm"
    );

    await assert.rejects(
      runSteps({}, steps, () => {}, {}),
      (error) => /EPERM: simulated/.test(error.message) && !SYMLINK_HINT.test(error.message)
    );
    assert.equal(symlinkMock.mock.callCount(), 3);
  });
});

test("copyPath reports file symlink EPERM inside a folder with the hint", async (testContext) => {
  await withTempDir(async (root) => {
    writeTree(root, { "repo/src/a.txt": "a" });
    makeBrokenLink(path.join(root, "repo"), "linked");
    mockSymlinkEperm(testContext);

    await assert.rejects(
      handleCopyPath({}, { from: path.join(root, "repo"), to: path.join(root, "copy") }, () => {}, {}),
      (error) => /can't create link ".*linked"/.test(error.message) && isNotRetryable(error)
    );
  });
});

test("copyPath keeps a junction EPERM inside a folder retryable", async (testContext) => {
  await withTempDir(async (root) => {
    writeTree(root, { "repo/src/a.txt": "a", "shared/b.txt": "b" });
    fs.symlinkSync(path.join(root, "shared"), path.join(root, "repo", "linked"), "junction");
    mockSymlinkEperm(testContext);

    await assert.rejects(
      handleCopyPath({}, { from: path.join(root, "repo"), to: path.join(root, "copy") }, () => {}, {}),
      (error) =>
        error.code === "EPERM" &&
        /EPERM: simulated/.test(error.message) &&
        !SYMLINK_HINT.test(error.message) &&
        error.retryable !== false
    );
  });
});

