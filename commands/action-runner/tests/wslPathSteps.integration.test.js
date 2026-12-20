"use strict";

// Runs createDir, listPaths, copyPath and deletePath against the real WSL scripts (see wslTestHarness.js).

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleCreateDir } = require("../handlers/createDirHandler");
const { handleListPaths } = require("../handlers/listPathsHandler");
const { handleCopyPath } = require("../handlers/copyPathHandler");
const { handleDeletePath } = require("../handlers/deletePathHandler");
const { isNotRetryable } = require("../stepRetry");
const { findSkipReason, sh, withWslTempDir, listTree, collectLogs } = require("./wslTestHarness");

// Every step opts in to WSL, so "/tmp/..." paths run inside WSL.
async function run(handler, step) {
  const context = {};
  const { lines, logInfo } = collectLogs();
  await handler({}, { wsl: true, ...step }, logInfo, context);
  return { context, lines };
}

const TREE_SCRIPT = `cd "$SFW_ROOT"
mkdir -p repoA/.git repoB plain deep/x/.git deep/x/y/.git "with space"
: > repoB/.git
: > a.TXT
: > "with space/b.md"
ln -s repoA linkToRepo
ln -s missing broken`;

test("createDir creates nested folders, accepts an existing one and refuses a file", async (t) => {
  const skip = await findSkipReason();
  if (skip) return t.skip(skip);

  await withWslTempDir(async (root) => {
    const target = `${root}/a/b`;
    const first = await run(handleCreateDir, { path: target, storeAs: "dir" });
    assert.equal(first.context.dir, target);
    assert.deepEqual(first.lines[0], `Created folder ${target}`);

    const second = await run(handleCreateDir, { path: `${target}/` });
    assert.equal(second.lines[0], `Folder already exists: ${target}`);

    await sh(': > "$SFW_ROOT/file"', { SFW_ROOT: root });
    await assert.rejects(run(handleCreateDir, { path: `${root}/file` }), (error) => error.code === "EEXIST" && isNotRetryable(error));
    await assert.rejects(run(handleCreateDir, { path: `${root}/file/sub` }), (error) => error.code === "ENOTDIR" && isNotRetryable(error));
  });
});

test("listPaths finds repositories with contains, matches names case-insensitively and skips links", async (t) => {
  const skip = await findSkipReason();
  if (skip) return t.skip(skip);

  await withWslTempDir(async (root) => {
    await sh(TREE_SCRIPT, { SFW_ROOT: root });

    const repos = await run(handleListPaths, { path: root, contains: ".git", type: "dir", storeAs: "repos" });
    assert.deepEqual(repos.context.repos, [
      { path: `${root}/repoA`, name: "repoA", type: "dir", relativePath: "repoA" },
      { path: `${root}/repoB`, name: "repoB", type: "dir", relativePath: "repoB" },
    ]);

    const deep = await run(handleListPaths, { path: root, contains: ".git", recursive: true, maxDepth: 2, storeAs: "r" });
    assert.deepEqual(deep.context.r.map((entry) => entry.relativePath), ["deep/x", "repoA", "repoB"]);

    const all = await run(handleListPaths, { path: root, storeAs: "all" });
    assert.deepEqual(all.context.all.map((entry) => `${entry.relativePath}:${entry.type}`), [
      "a.TXT:file", "deep:dir", "linkToRepo:dir", "plain:dir", "repoA:dir", "repoB:dir", "with space:dir",
    ]);

    const text = await run(handleListPaths, { path: root, pattern: "*.txt", storeAs: "t" });
    assert.deepEqual(text.context.t.map((entry) => entry.name), ["a.TXT"]);
    const exact = await run(handleListPaths, { path: root, pattern: "*.txt", caseSensitive: true, storeAs: "t" });
    assert.deepEqual(exact.context.t, []);

    const nested = await run(handleListPaths, { path: root, pattern: "*.md", recursive: true, storeAs: "md" });
    assert.deepEqual(nested.context.md.map((entry) => entry.path), [`${root}/with space/b.md`]);
  });
});

test("listPaths handles missing folders, files and optional", async (t) => {
  const skip = await findSkipReason();
  if (skip) return t.skip(skip);

  await withWslTempDir(async (root) => {
    await sh(': > "$SFW_ROOT/file"', { SFW_ROOT: root });
    const missing = await run(handleListPaths, { path: `${root}/missing`, optional: true, storeAs: "x" });
    assert.deepEqual(missing.context.x, []);
    await assert.rejects(run(handleListPaths, { path: `${root}/missing`, storeAs: "x" }), /folder not found/);
    await assert.rejects(run(handleListPaths, { path: `${root}/file`, storeAs: "x" }), (error) => error.code === "ENOTDIR" && isNotRetryable(error));
  });
});

test("copyPath copies a folder with excludes and links, and refuses bad shapes", async (t) => {
  const skip = await findSkipReason();
  if (skip) return t.skip(skip);

  await withWslTempDir(async (root) => {
    await sh(`cd "$SFW_ROOT" && mkdir -p src/a/node_modules/pkg src/.git src/[x] && echo hi > src/a/f.LOG && echo k > src/a/keep.txt && ln -s a src/lnk && : > "src/[x]/y"`, { SFW_ROOT: root });

    const copied = await run(handleCopyPath, { from: `${root}/src`, to: `${root}/out/dst`, exclude: ["NODE_MODULES", "*.log", "[x]"], storeAs: "to" });
    assert.equal(copied.context.to, `${root}/out/dst`);
    assert.deepEqual(await listTree(`${root}/out/dst`), [".git/", "a/", "a/keep.txt", "lnk@"]);

    await assert.rejects(
      run(handleCopyPath, { from: `${root}/src`, to: `${root}/out/dst`, overwrite: false }),
      (error) => /destination already exists/.test(error.message) && isNotRetryable(error)
    );
    await assert.rejects(
      run(handleCopyPath, { from: `${root}/src`, to: `${root}/src/inner` }),
      (error) => error.code === "ERR_FS_CP_EINVAL" && isNotRetryable(error)
    );
    await assert.rejects(
      run(handleCopyPath, { from: `${root}/src/a/keep.txt`, to: `${root}/src/a` }),
      (error) => error.code === "ERR_FS_CP_NON_DIR_TO_DIR" && isNotRetryable(error)
    );
    await assert.rejects(run(handleCopyPath, { from: `${root}/nope`, to: `${root}/x` }), /source not found/);

    await run(handleCopyPath, { from: `${root}/src/a/keep.txt`, to: `${root}/copy/keep.txt` });
    assert.equal(await sh('cat "$SFW_ROOT/copy/keep.txt"', { SFW_ROOT: root }), "k\n");
    await run(handleCopyPath, { from: `${root}/src/lnk`, to: `${root}/copy/lnk` });
    assert.equal(await sh('readlink "$SFW_ROOT/copy/lnk"', { SFW_ROOT: root }), "a\n");
  });
});

test("copyPath copies names that look like tar options as plain files", async (t) => {
  const skip = await findSkipReason();
  if (skip) return t.skip(skip);

  await withWslTempDir(async (root) => {
    await sh(
      'cd "$SFW_ROOT" && mkdir src && printf one > "src/--checkpoint=1" && printf two > src/-C && printf three > "src/--checkpoint-action=exec=touch ran"',
      { SFW_ROOT: root }
    );

    await run(handleCopyPath, { from: `${root}/src`, to: `${root}/dst` });
    const names = ["--checkpoint-action=exec=touch ran", "--checkpoint=1", "-C"];
    assert.deepEqual(await listTree(`${root}/dst`), names);
    assert.deepEqual(await listTree(`${root}/src`), names, "tar ran no command");
    assert.equal(await sh('cat "$SFW_ROOT/dst/--checkpoint=1" "$SFW_ROOT/dst/-C"', { SFW_ROOT: root }), "onetwo");
  });
});

test("deletePath deletes files, links and folders and refuses protected places", async (t) => {
  const skip = await findSkipReason();
  if (skip) return t.skip(skip);

  await withWslTempDir(async (root) => {
    const home = (await sh('realpath -m -- "$HOME"')).trim();
    await sh(`cd "$SFW_ROOT" && mkdir -p empty full/sub && : > file && ln -s full link && ln -s "$(dirname -- "$SFW_HOME")" homeParent`, { SFW_ROOT: root, SFW_HOME: home });

    assert.deepEqual((await run(handleDeletePath, { path: `${root}/file`, storeAs: "d" })).context.d, { path: `${root}/file`, deleted: true, type: "file" });
    assert.equal((await run(handleDeletePath, { path: `${root}/link`, storeAs: "d" })).context.d.type, "link");
    assert.deepEqual(await listTree(`${root}/full`), ["sub/"], "a link is removed as a link");
    await run(handleDeletePath, { path: `${root}/empty` });
    await assert.rejects(run(handleDeletePath, { path: `${root}/full` }), (error) => /folder is not empty/.test(error.message) && isNotRetryable(error));
    await run(handleDeletePath, { path: `${root}/full`, recursive: true });

    const missing = await run(handleDeletePath, { path: `${root}/full`, optional: true, storeAs: "d" });
    assert.deepEqual(missing.context.d, { path: `${root}/full`, deleted: false, type: null });
    await assert.rejects(run(handleDeletePath, { path: `${root}/full` }), /path not found/);

    // Never recursive here: even if a guard failed, a non-empty folder would not be deleted.
    const refused = (pattern) => (error) => pattern.test(error.message) && isNotRetryable(error);
    await assert.rejects(run(handleDeletePath, { path: "/" }), refused(/WSL root folder/));
    await assert.rejects(run(handleDeletePath, { path: "/tmp" }), refused(/top-level WSL folder/));
    await assert.rejects(run(handleDeletePath, { path: home }), refused(/home folder/));
    const homeThroughLink = `${root}/homeParent/${home.split("/").pop()}`;
    await assert.rejects(run(handleDeletePath, { path: homeThroughLink }), refused(/home folder/));
    assert.equal((await sh('[ -d "$HOME" ] && echo yes')).trim(), "yes");
  });
});
