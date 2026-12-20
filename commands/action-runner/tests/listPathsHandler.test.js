"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { handleListPaths } = require("../handlers/listPathsHandler");
const { withTempDir, writeTree, collectLogs } = require("./pathStepTestUtils");

const isNotRetryable = (error) => error.retryable === false;

async function list(step) {
  const context = {};
  await handleListPaths({}, { storeAs: "found", ...step }, () => {}, context);
  return context.found;
}

const relativePaths = (entries) => entries.map((entry) => entry.relativePath);

test("listPaths lists direct entries as { path, name, type, relativePath }, sorted", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "b.txt": "", "A.md": "", "sub/inner.txt": "" });
    const entries = await list({ path: root });

    assert.deepEqual(relativePaths(entries), ["A.md", "b.txt", "sub"]);
    assert.deepEqual(entries[2], { path: path.join(root, "sub"), name: "sub", type: "dir", relativePath: "sub" });
  });
});

test("listPaths filters by pattern (case-insensitive by default) and type", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "My-PLAN.md": "", "notes.md": "", "plan.txt": "", "plan-folder.md/x": "" });

    assert.deepEqual(relativePaths(await list({ path: root, pattern: "*plan*.md", type: "file" })), ["My-PLAN.md"]);
    assert.deepEqual(relativePaths(await list({ path: root, pattern: "*plan*.md", type: "dir" })), ["plan-folder.md"]);
    assert.deepEqual(relativePaths(await list({ path: root, pattern: "*plan*", caseSensitive: true })), [
      "plan-folder.md",
      "plan.txt",
    ]);
  });
});

test("listPaths walks subfolders with recursive and stops at maxDepth", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a.tmp": "", "one/b.tmp": "", "one/two/c.tmp": "" });

    assert.deepEqual(relativePaths(await list({ path: root, pattern: "*.tmp" })), ["a.tmp"]);
    assert.deepEqual(relativePaths(await list({ path: root, pattern: "*.tmp", recursive: true })), [
      "a.tmp",
      path.join("one", "b.tmp"),
      path.join("one", "two", "c.tmp"),
    ]);
    assert.deepEqual(relativePaths(await list({ path: root, pattern: "*.tmp", recursive: true, maxDepth: 2 })), [
      "a.tmp",
      path.join("one", "b.tmp"),
    ]);
  });
});

test("listPaths contains keeps only folders holding that name (e.g. Git repos)", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "repo-a/.git/HEAD": "", "worktree/.git": "gitdir: x", "plain/readme.md": "", "file.txt": "" });
    assert.deepEqual(relativePaths(await list({ path: root, contains: ".git" })), ["repo-a", "worktree"]);
  });
});

test("listPaths reports a junction by its target type but does not walk into it", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "real/inside.txt": "" });
    fs.symlinkSync(path.join(root, "real"), path.join(root, "link"), "junction");

    const entries = await list({ path: root, recursive: true });
    assert.deepEqual(relativePaths(entries), ["link", "real", path.join("real", "inside.txt")]);
    assert.equal(entries[0].type, "dir");
  });
});

test("listPaths fails on a missing folder unless optional", async () => {
  await withTempDir(async (root) => {
    const missing = path.join(root, "missing");
    await assert.rejects(list({ path: missing }), (error) => /folder not found/.test(error.message) && !isNotRetryable(error));
    assert.deepEqual(await list({ path: missing, optional: true }), []);
  });
});

test("listPaths on a file fails without retry", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a.txt": "" });
    await assert.rejects(
      list({ path: path.join(root, "a.txt") }),
      (error) => /listPaths: can't list/.test(error.message) && isNotRetryable(error)
    );
  });
});

test("listPaths rejects a pattern with separators resolved at run time", async () => {
  await withTempDir(async (root) => {
    await assert.rejects(list({ path: root, pattern: "sub/*.md" }), (error) => /"pattern" must be/.test(error.message));
  });
});

test('listPaths rejects contains "." or ".." resolved at run time', async () => {
  await withTempDir(async (root) => {
    for (const contains of [".", ".."]) {
      await assert.rejects(
        list({ path: root, contains }),
        (error) => /"contains" must be a real file or folder name/.test(error.message) && isNotRetryable(error)
      );
    }
  });
});

test('listPaths rejects contains with "*" or "?" resolved at run time', async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "repo/.git/HEAD": "" });
    for (const contains of ["*.git", ".gi?", "*"]) {
      await assert.rejects(
        list({ path: root, contains }),
        (error) =>
          error.message === '[Action Runner] listPaths: "contains" must be one exact file or folder name, without "*" or "?"' &&
          isNotRetryable(error)
      );
    }
  });
});

test("listPaths still allows * and ? in pattern resolved at run time", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a1.txt": "" });
    assert.deepEqual(relativePaths(await list({ path: root, pattern: "a?.*" })), ["a1.txt"]);
  });
});

test("listPaths logs the count", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a.txt": "" });
    const { lines, logInfo } = collectLogs();
    await handleListPaths({}, { path: root, storeAs: "found" }, logInfo, {});
    assert.match(lines[0], /Found 1 path\(s\) matching "\*"/);
  });
});
