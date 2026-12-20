"use strict";

// Runs readFile, writeFile, apiRequest saveTo and ifElse fileExists/dirExists against the real
// WSL scripts (see wslTestHarness.js).

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleReadFile } = require("../handlers/readFileHandler");
const { handleWriteFile } = require("../handlers/writeFileHandler");
const { resolveSaveTarget, saveResponseToFile } = require("../handlers/apiSaveTo");
const { evaluateConditionWithWsl } = require("../pathTypeCheck");
const { isNotRetryable } = require("../stepRetry");
const { findSkipReason, sh, withWslTempDir, listTree, collectLogs } = require("./wslTestHarness");

// Every step opts in to WSL, so "/tmp/..." paths run inside WSL.
async function run(handler, step) {
  const context = {};
  const { lines, logInfo } = collectLogs();
  await handler({}, { wsl: true, ...step }, logInfo, context);
  return { context, lines };
}

test("writeFile writes, appends and backs up; readFile reads it back", async (t) => {
  const skip = await findSkipReason();
  if (skip) return t.skip(skip);

  await withWslTempDir(async (root) => {
    const filePath = `${root}/logs/STATUS.md`;
    const written = await run(handleWriteFile, { path: filePath, content: "- one\n", storeAs: "file" });
    assert.equal(written.context.file, filePath);
    await run(handleWriteFile, { path: filePath, content: "- dois ✓\n", append: true });

    const lines = await run(handleReadFile, { path: filePath, format: "lines", storeAs: "lines" });
    assert.deepEqual(lines.context.lines, ["- one", "- dois ✓"]);

    await run(handleWriteFile, { path: `${root}/data.json`, content: { a: [1, 2] } });
    const json = await run(handleReadFile, { path: `${root}/data.json`, format: "json", storeAs: "json" });
    assert.deepEqual(json.context.json, { a: [1, 2] });

    const backup = await run(handleWriteFile, { path: filePath, content: "new", backupIfExists: true });
    assert.match(backup.lines[0], /^Backed up existing file to .*\/logs\/STATUS-old-.*\.md$/);
    assert.equal((await listTree(`${root}/logs`)).length, 2);
    assert.equal((await run(handleReadFile, { path: filePath, storeAs: "text" })).context.text, "new");
  });
});

test("readFile handles missing files, optional and folders", async (t) => {
  const skip = await findSkipReason();
  if (skip) return t.skip(skip);

  await withWslTempDir(async (root) => {
    const missing = await run(handleReadFile, { path: `${root}/missing.txt`, optional: true, storeAs: "x" });
    assert.equal(missing.context.x, null);
    await assert.rejects(run(handleReadFile, { path: `${root}/missing.txt`, storeAs: "x" }), /readFile: file not found/);
    await assert.rejects(run(handleReadFile, { path: root, storeAs: "x" }), /readFile: cannot read .*: EISDIR/);
    await assert.rejects(run(handleWriteFile, { path: root, content: "x" }), /writeFile: can't write .*EISDIR/);
  });
});

test("saveTo moves a downloaded body into WSL and refuses a folder", async (t) => {
  const skip = await findSkipReason();
  if (skip) return t.skip(skip);

  await withWslTempDir(async (root) => {
    const saveTarget = resolveSaveTarget({ wsl: true, saveToDir: `${root}/downloads`, fileName: "report.txt" });
    assert.equal(saveTarget.path, `${root}/downloads/report.txt`);

    const saved = await saveResponseToFile(new Response("hello download"), saveTarget);
    assert.deepEqual(saved, { path: `${root}/downloads/report.txt`, bytes: 14 });
    assert.equal(await sh('cat "$SFW_ROOT/downloads/report.txt"', { SFW_ROOT: root }), "hello download");
    assert.deepEqual(await listTree(`${root}/downloads`), ["report.txt"], "no part file is left");

    await assert.rejects(
      saveResponseToFile(new Response("x"), resolveSaveTarget({ wsl: true, saveTo: `${root}/downloads` })),
      (error) => error.code === "EISDIR" && isNotRetryable(error)
    );
  });
});

test("fileExists and dirExists check UNC WSL paths", async (t) => {
  const skip = await findSkipReason();
  if (skip) return t.skip(skip);

  // ifElse has no "wsl" option, so it needs the UNC form, which names the distro.
  const distro = await sh('printf %s "${WSL_DISTRO_NAME:-Local}"');
  const unc = (posixPath) => `//wsl.localhost/${distro}${posixPath}`;

  await withWslTempDir(async (root) => {
    await sh(': > "$SFW_ROOT/file"', { SFW_ROOT: root });
    assert.equal(await evaluateConditionWithWsl(unc(`${root}/file`), "fileExists"), true);
    assert.equal(await evaluateConditionWithWsl(unc(`${root}/file`), "dirExists"), false);
    assert.equal(await evaluateConditionWithWsl(unc(root), "dirExists"), true);
    assert.equal(await evaluateConditionWithWsl(unc(`${root}/missing`), "fileExists"), false);
  });
});
