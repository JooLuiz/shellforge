"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { walkFolder } = require("../handlers/listPathsWalk");
const { withTempDir, writeTree } = require("./pathStepTestUtils");

const ALL = { pattern: "*", type: "any", contains: null, caseSensitive: false, maxDepth: Infinity };
const relativePaths = (entries) => entries.map((entry) => entry.relativePath);
const noSkip = () => assert.fail("onSkip should not be called");

/** Creates a file symlink, or returns false where the OS does not allow it (no admin/dev mode). */
function trySymlinkFile(target, linkPath) {
  try {
    fs.symlinkSync(target, linkPath, "file");
    return true;
  } catch (error) {
    if (error.code === "EPERM") {
      return false;
    }
    throw error;
  }
}

/** Replaces fs.readdirSync for the duration of `body`. */
async function withReaddir(fake, body) {
  const original = fs.readdirSync;
  fs.readdirSync = (folderPath, options) => fake(folderPath, options, original);
  try {
    return await body();
  } finally {
    fs.readdirSync = original;
  }
}

test("walkFolder reports a file symlink as a file and a junction as a dir", async (t) => {
  await withTempDir(async (root) => {
    writeTree(root, { "real/inside.txt": "", "target.txt": "x" });
    fs.symlinkSync(path.join(root, "real"), path.join(root, "junction"), "junction");
    if (!trySymlinkFile(path.join(root, "target.txt"), path.join(root, "file-link"))) {
      t.skip("file symlinks need admin or developer mode");
      return;
    }

    const entries = walkFolder(root, ALL, noSkip);
    const byName = Object.fromEntries(entries.map((entry) => [entry.relativePath, entry.type]));

    assert.equal(byName["file-link"], "file");
    assert.equal(byName.junction, "dir");
    assert.equal(byName[path.join("junction", "inside.txt")], undefined);
  });
});

test("walkFolder leaves out broken links (deleted junction and file symlink targets)", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "gone/x.txt": "", "gone.txt": "", "kept.txt": "" });
    fs.symlinkSync(path.join(root, "gone"), path.join(root, "broken-junction"), "junction");
    const hasFileLink = trySymlinkFile(path.join(root, "gone.txt"), path.join(root, "broken-file"));
    fs.rmSync(path.join(root, "gone"), { recursive: true });
    fs.rmSync(path.join(root, "gone.txt"));

    const names = relativePaths(walkFolder(root, ALL, noSkip));

    assert.deepEqual(names, ["kept.txt"]);
    assert.equal(names.includes("broken-file"), false, `file link created: ${hasFileLink}`);
  });
});

test("walkFolder skips special files and links to them", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a.txt": "" });
    const special = {
      name: "socket",
      isDirectory: () => false,
      isFile: () => false,
      isSymbolicLink: () => false,
    };
    const linkToSpecial = { ...special, name: "dev-link", isSymbolicLink: () => true };

    const entries = await withReaddir(
      (folderPath, options, original) => [...original(folderPath, options), special, linkToSpecial],
      async () => {
        const originalStat = fs.statSync;
        fs.statSync = (target) =>
          target.endsWith("dev-link") ? { isDirectory: () => false, isFile: () => false } : originalStat(target);
        try {
          return walkFolder(root, ALL, noSkip);
        } finally {
          fs.statSync = originalStat;
        }
      }
    );

    assert.deepEqual(relativePaths(entries), ["a.txt"]);
  });
});

test("walkFolder calls onSkip for an unreadable subfolder and keeps walking", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "locked/secret.txt": "", "open/ok.txt": "" });
    const lockedPath = path.join(root, "locked");
    const skipped = [];

    const entries = await withReaddir(
      (folderPath, options, original) => {
        if (folderPath === lockedPath) {
          throw Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });
        }
        return original(folderPath, options);
      },
      async () => walkFolder(root, ALL, (folderPath, error) => skipped.push([folderPath, error.code]))
    );

    assert.deepEqual(skipped, [[lockedPath, "EACCES"]]);
    assert.deepEqual(relativePaths(entries), ["locked", "open", path.join("open", "ok.txt")]);
  });
});

test("walkFolder rethrows a root read error without calling onSkip", async () => {
  await withTempDir(async (root) => {
    assert.throws(() => walkFolder(path.join(root, "missing"), ALL, noSkip), { code: "ENOENT" });
    writeTree(root, { "file.txt": "" });
    assert.throws(() => walkFolder(path.join(root, "file.txt"), ALL, noSkip), { code: "ENOTDIR" });
  });
});

test("walkFolder maxDepth limits walking: 1 is the root only, 2 includes one level", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a/b/c/d.txt": "" });

    assert.deepEqual(relativePaths(walkFolder(root, { ...ALL, maxDepth: 1 }, noSkip)), ["a"]);
    assert.deepEqual(relativePaths(walkFolder(root, { ...ALL, maxDepth: 2 }, noSkip)), ["a", path.join("a", "b")]);
    assert.equal(walkFolder(root, ALL, noSkip).length, 4);
  });
});

test("walkFolder contains matches a .git folder or a .git file, never a file entry", async () => {
  await withTempDir(async (root) => {
    writeTree(root, {
      "repo/.git/HEAD": "",
      "worktree/.git": "gitdir: ../repo/.git",
      "plain/readme.md": "",
      "nested/inner/.git/HEAD": "",
      ".git": "a file at the root",
    });

    const options = { ...ALL, contains: ".git" };
    assert.deepEqual(relativePaths(walkFolder(root, options, noSkip)), [
      path.join("nested", "inner"),
      "repo",
      "worktree",
    ]);
  });
});

test("walkFolder contains still applies the pattern and type filters", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "app-one/package.json": "", "lib-two/package.json": "", "app-three/x": "" });

    const options = { ...ALL, pattern: "app-*", type: "dir", contains: "package.json", maxDepth: 1 };
    assert.deepEqual(relativePaths(walkFolder(root, options, noSkip)), ["app-one"]);
    assert.deepEqual(relativePaths(walkFolder(root, { ...options, type: "file" }, noSkip)), []);
  });
});

test("walkFolder type filter keeps only files or only folders", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "a.txt": "", "dir/b.txt": "" });

    assert.deepEqual(relativePaths(walkFolder(root, { ...ALL, type: "file" }, noSkip)), [
      "a.txt",
      path.join("dir", "b.txt"),
    ]);
    assert.deepEqual(relativePaths(walkFolder(root, { ...ALL, type: "dir" }, noSkip)), ["dir"]);
  });
});

test("walkFolder sorts case-insensitively and breaks case-only ties by code point", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "b.txt": "", "C.txt": "", "a.txt": "" });
    const fakeNames = ["readme", "README", "Readme"].map((name) => ({
      name,
      isDirectory: () => false,
      isFile: () => true,
      isSymbolicLink: () => false,
    }));

    const entries = await withReaddir(
      (folderPath, options, original) => [...original(folderPath, options), ...fakeNames],
      async () => walkFolder(root, ALL, noSkip)
    );

    assert.deepEqual(relativePaths(entries), ["a.txt", "b.txt", "C.txt", "README", "Readme", "readme"]);
  });
});

test("walkFolder keeps duplicate relative paths stable (equal keys compare as 0)", async () => {
  await withTempDir(async (root) => {
    const dup = { name: "same", isDirectory: () => false, isFile: () => true, isSymbolicLink: () => false };

    const entries = await withReaddir(
      () => [dup, { ...dup }, { ...dup, name: "Same" }],
      async () => walkFolder(root, ALL, noSkip)
    );

    assert.deepEqual(relativePaths(entries), ["Same", "same", "same"]);
  });
});

test("walkFolder returns absolute paths and names for nested entries", async () => {
  await withTempDir(async (root) => {
    writeTree(root, { "one/two.txt": "" });

    const [, nested] = walkFolder(root, ALL, noSkip);
    assert.deepEqual(nested, {
      path: path.join(root, "one", "two.txt"),
      name: "two.txt",
      type: "file",
      relativePath: path.join("one", "two.txt"),
    });
  });
});
