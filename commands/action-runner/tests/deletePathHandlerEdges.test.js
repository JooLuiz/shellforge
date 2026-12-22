"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { handleDeletePath } = require("../handlers/deletePathHandler");
const { withTempDir, writeTree, collectLogs } = require("./pathStepTestUtils");

const isNotRetryable = (error) => error.retryable === false;

async function remove(step, logInfo = () => {}) {
  const context = {};
  await handleDeletePath({}, step, logInfo, context);
  return context;
}

/** Replaces fs[name] for the duration of `body`. */
async function withFsStub(name, fake, body) {
  const original = fs[name];
  fs[name] = fake;
  try {
    return await body();
  } finally {
    fs[name] = original;
  }
}

test("deletePath rejects an empty, blank or non-string path without retry", async () => {
  for (const value of ["", "   ", undefined, 7, { path: "C:\\x" }]) {
    await assert.rejects(
      remove({ path: value }),
      // An entry object also gets a hint to use its ".path".
      (error) => error.message.startsWith('[Action Runner] deletePath: "path" must be a non-empty path') && isNotRetryable(error)
    );
  }
});

test("deletePath without storeAs deletes and stores nothing", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a.txt": "x" });
    const { lines, logInfo } = collectLogs();

    const context = await remove({ path: path.join(root, "a.txt") }, logInfo);

    assert.deepEqual(context, {});
    assert.equal(fs.existsSync(path.join(root, "a.txt")), false);
    assert.deepEqual(lines, [`Deleted file ${path.join(root, "a.txt")}`]);
  });
});

test("deletePath ignores an empty storeAs", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a.txt": "x" });
    const context = await remove({ path: path.join(root, "a.txt"), storeAs: "" });
    assert.deepEqual(context, {});
  });
});

test("deletePath optional on a missing path stores deleted:false and logs it", async () => {
  await withTempDir(async (root) => {
    const missing = path.join(root, "nope");
    const { lines, logInfo } = collectLogs();

    const context = await remove({ path: missing, optional: true, storeAs: "r" }, logInfo);

    assert.deepEqual(context.r, { path: missing, deleted: false, type: null });
    assert.deepEqual(lines, [`Nothing to delete, path not found: ${missing}`, "Stored delete result in context.r"]);
  });
});

test("deletePath treats a path under a file as missing (ENOENT/ENOTDIR)", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a.txt": "x" });
    const underFile = path.join(root, "a.txt", "child");

    await assert.rejects(remove({ path: underFile }), /path not found/);
    const context = await remove({ path: underFile, optional: true, storeAs: "r" });
    assert.equal(context.r.deleted, false);
  });
});

test("deletePath non-empty folder error names the folder and is not retried", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "full/a.txt": "" });
    const folder = path.join(root, "full");

    await assert.rejects(remove({ path: folder, recursive: false }), (error) => {
      assert.equal(
        error.message,
        `[Action Runner] deletePath: folder is not empty: "${folder}" (set "recursive": true to delete it with its contents)`
      );
      return isNotRetryable(error);
    });
    assert.equal(fs.existsSync(path.join(folder, "a.txt")), true);
  });
});

test("deletePath removes a file symlink but keeps its target", async (t) => {
  await withTempDir(async (root) => {
    writeTree(root, { "target.txt": "keep" });
    const link = path.join(root, "link.txt");
    try {
      fs.symlinkSync(path.join(root, "target.txt"), link, "file");
    } catch (error) {
      if (error.code === "EPERM") {
        t.skip("file symlinks need admin or developer mode");
        return;
      }
      throw error;
    }

    const context = await remove({ path: link, storeAs: "r" });

    assert.deepEqual(context.r, { path: link, deleted: true, type: "link" });
    assert.equal(fs.readFileSync(path.join(root, "target.txt"), "utf8"), "keep");
  });
});

test("deletePath removes a broken junction as a link", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "gone/x": "" });
    const link = path.join(root, "j");
    fs.symlinkSync(path.join(root, "gone"), link, "junction");
    fs.rmSync(path.join(root, "gone"), { recursive: true });

    const context = await remove({ path: link, storeAs: "r" });

    assert.equal(context.r.type, "link");
    assert.equal(fs.existsSync(link), false);
  });
});

test("deletePath wraps a non-missing read error (e.g. EACCES) and keeps it retryable", async () => {
  await withTempDir(async (root) => {
    const target = path.join(root, "locked.txt");
    const denied = Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });

    await withFsStub("lstatSync", () => {
      throw denied;
    }, async () => {
      await assert.rejects(remove({ path: target, optional: true }), (error) => {
        assert.equal(error.message, `[Action Runner] deletePath: can't read "${target}": EACCES: permission denied`);
        assert.equal(error.code, "EACCES");
        assert.equal(error.cause, denied);
        return !isNotRetryable(error);
      });
    });
  });
});

test("deletePath wraps a removal failure (EBUSY) as a retryable step error", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "busy.txt": "" });
    const target = path.join(root, "busy.txt");

    await withFsStub("rmSync", () => {
      throw Object.assign(new Error("EBUSY: resource busy or locked"), { code: "EBUSY" });
    }, async () => {
      await assert.rejects(
        remove({ path: target }),
        (error) =>
          error.message === `[Action Runner] deletePath: can't delete "${target}": EBUSY: resource busy or locked` &&
          error.code === "EBUSY" &&
          !isNotRetryable(error)
      );
    });
    assert.equal(fs.existsSync(target), true);
  });
});

test("deletePath ENOTEMPTY with recursive is reported as a plain step error", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "d/x": "" });
    const folder = path.join(root, "d");

    await withFsStub("rmSync", () => {
      throw Object.assign(new Error("ENOTEMPTY: directory not empty"), { code: "ENOTEMPTY" });
    }, async () => {
      await assert.rejects(remove({ path: folder, recursive: true }), (error) => {
        assert.match(error.message, /can't delete .*ENOTEMPTY/);
        return !isNotRetryable(error);
      });
    });
  });
});

test("deletePath removes an empty folder with recursive and stores type dir", async () => {
  await withTempDir(async (root) => {
    fs.mkdirSync(path.join(root, "empty"));
    const context = await remove({ path: path.join(root, "empty"), recursive: true, storeAs: "r" });
    assert.deepEqual(context.r, { path: path.join(root, "empty"), deleted: true, type: "dir" });
  });
});
