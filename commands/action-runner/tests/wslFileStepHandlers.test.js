"use strict";

// readFile, writeFile, saveTo and ifElse fileExists/dirExists on WSL paths, with a fake wsl.exe.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { handleReadFile } = require("../handlers/readFileHandler");
const { handleWriteFile } = require("../handlers/writeFileHandler");
const { handleIfElse } = require("../handlers/ifElseHandler");
const { resolveSaveTarget, saveResponseToFile } = require("../handlers/apiSaveTo");
const { evaluateConditionWithWsl } = require("../pathTypeCheck");
const { WSL_EXIT_CODES } = require("../wsl/wslExitCodes");
const { isNotRetryable } = require("../stepRetry");
const { withFakeWsl, runHandler } = require("./wslFakeLauncher");
const { WINDOWS_PATHS } = require("./platformSkip");

test("readFile reads bytes from WSL and parses them", async () => {
  await withFakeWsl(() => ({ stdout: Buffer.from('\uFEFF{"a":1}', "utf8") }), async (fake) => {
    const read = await runHandler(handleReadFile, { wsl: true, path: "/srv/a.json", format: "json", storeAs: "data", wslDistro: "Ubuntu" });
    assert.deepEqual(read.context.data, { a: 1 });
    assert.equal(fake.calls[0].env.SFW_PATH, "/srv/a.json");
    assert.equal(fake.calls[0].distro, "Ubuntu");
    assert.match(read.lines[0], /from \/srv\/a.json as json/);
  });
});

test("readFile: a missing WSL file is null with optional, other errors keep their code", async () => {
  await withFakeWsl(() => ({ exitCode: WSL_EXIT_CODES.ENOENT }), async () => {
    assert.equal((await runHandler(handleReadFile, { wsl: true, path: "/srv/x", optional: true, storeAs: "x" })).context.x, null);
    await assert.rejects(runHandler(handleReadFile, { wsl: true, path: "/srv/x", storeAs: "x" }), /readFile: file not found: \/srv\/x/);
  });
  await withFakeWsl(() => ({ exitCode: WSL_EXIT_CODES.EISDIR, stderr: "Is a directory" }), async () => {
    await assert.rejects(runHandler(handleReadFile, { wsl: true, path: "/srv", storeAs: "x" }), /readFile: cannot read \/srv: EISDIR/);
  });
  await withFakeWsl(() => ({ spawnError: Object.assign(new Error("x"), { code: "ENOENT" }) }), async () => {
    await assert.rejects(runHandler(handleReadFile, { wsl: true, path: "/srv", storeAs: "x" }), (error) =>
      error.message === "[Action Runner] readFile: wsl.exe was not found (is WSL installed?)" && isNotRetryable(error)
    );
  });
  await assert.rejects(runHandler(handleReadFile, { wsl: true, path: 7, storeAs: "x" }), /readFile: "path" must be a non-empty path/);
});

test("writeFile sends the content on stdin with append and backup options", async () => {
  let answer = {};
  await withFakeWsl(() => answer, async (fake) => {
    const written = await runHandler(handleWriteFile, { wsl: true, path: "/srv/STATUS.md", content: "- ok ✓\n", append: true, storeAs: "file" });
    assert.equal(fake.calls[0].input.toString("utf8"), "- ok ✓\n");
    assert.equal(fake.calls[0].env.SFW_APPEND, "1");
    assert.equal(fake.calls[0].env.SFW_BACKUP, undefined);
    assert.equal(written.context.file, "/srv/STATUS.md");
    assert.deepEqual(written.lines, ["Appended 7 chars to /srv/STATUS.md", "Stored file path in context.file"]);

    answer = { stdout: "backup" };
    const backed = await runHandler(handleWriteFile, { wsl: true, path: "\\\\wsl$\\Ubuntu\\srv\\a.json", content: { a: 1 }, backupIfExists: true });
    assert.equal(fake.calls[1].env.SFW_APPEND, "0");
    assert.match(fake.calls[1].env.SFW_BACKUP, /^\/srv\/a-old-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}\.json$/);
    assert.match(backed.lines[0], /^Backed up existing file to \\\\wsl\$\\Ubuntu\\srv\\a-old-.*\.json$/);
    assert.equal(backed.lines[1], "Wrote 12 chars to \\\\wsl$\\Ubuntu\\srv\\a.json");
  });
});

test("writeFile wraps WSL file errors and passes other errors through", async () => {
  await withFakeWsl(() => ({ exitCode: WSL_EXIT_CODES.EACCES, stderr: "Permission denied" }), async () => {
    await assert.rejects(runHandler(handleWriteFile, { wsl: true, path: "/srv/x", content: "x" }), (error) =>
      error.message === '[Action Runner] writeFile: can\'t write "/srv/x": EACCES: Permission denied'
    );
  });
  await withFakeWsl(() => ({ exitCode: 1, stderr: "sh: cannot create" }), async () => {
    await assert.rejects(runHandler(handleWriteFile, { wsl: true, path: "/srv/x", content: "x" }), /writeFile: WSL command failed/);
  });
});

test("saveTo resolves WSL targets and moves the download into WSL", { skip: WINDOWS_PATHS }, async () => {
  const unc = resolveSaveTarget({ saveToDir: "\\\\wsl.localhost\\Ubuntu\\dl", fileName: "r.txt" });
  assert.equal(unc.path, "\\\\wsl.localhost\\Ubuntu\\dl\\r.txt");
  assert.equal(unc.target.path, "/dl/r.txt");
  assert.throws(() => resolveSaveTarget({ saveTo: "C:\\x", wslDistro: "Ubuntu" }), (error) => /only applies to WSL paths/.test(error.message) && isNotRetryable(error));

  await withFakeWsl(() => ({}), async (fake) => {
    const saveTarget = resolveSaveTarget({ wsl: true, saveTo: "/dl/r.txt" });
    const saved = await saveResponseToFile(new Response("hello"), saveTarget);
    assert.deepEqual(saved, { path: "/dl/r.txt", bytes: 5 });
    assert.equal(fake.calls[0].input.toString("utf8"), "hello");
    assert.equal(fake.calls[0].env.SFW_BYTES, "5");
    assert.match(fake.calls[0].env.SFW_PART_NAME, /^[0-9a-f]{16}$/);
  });
});

test("saveTo to a WSL path names the user's path when the local download fails", async (t) => {
  // A file where the temporary folder should be: creating the download there fails.
  const blocker = path.join(os.tmpdir(), `sf-not-a-folder-${process.pid}`);
  fs.writeFileSync(blocker, "x");
  const saved = { TEMP: process.env.TEMP, TMP: process.env.TMP, TMPDIR: process.env.TMPDIR };
  t.after(() => {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
    fs.rmSync(blocker, { force: true });
  });

  await withFakeWsl(() => ({}), async (fake) => {
    const saveTarget = resolveSaveTarget({ wsl: true, saveTo: "/dl/r.txt" });
    process.env.TEMP = process.env.TMP = process.env.TMPDIR = path.join(blocker, "sub");
    await assert.rejects(saveResponseToFile(new Response("x"), saveTarget), (error) =>
      error.message.startsWith('[Action Runner] apiRequest saveTo: can\'t write "/dl/r.txt": ENOTDIR')
    );
    assert.equal(fake.calls.length, 0);
  });
});

test("saveTo maps WSL failures: a folder target is final, others retryable", async () => {
  await withFakeWsl(() => ({ exitCode: WSL_EXIT_CODES.EISDIR, stderr: "Is a directory" }), async () => {
    await assert.rejects(saveResponseToFile(new Response("x"), resolveSaveTarget({ wsl: true, saveTo: "/dl" })), (error) =>
      error.message === '[Action Runner] apiRequest saveTo: can\'t write "/dl": EISDIR: Is a directory' && isNotRetryable(error)
    );
  });
  await withFakeWsl(() => ({ exitCode: 1, stderr: "incomplete write" }), async () => {
    await assert.rejects(saveResponseToFile(new Response("x"), resolveSaveTarget({ wsl: true, saveTo: "/dl/x" })), (error) =>
      /WSL command failed/.test(error.message) && !isNotRetryable(error)
    );
  });
});

test("fileExists and dirExists check WSL paths inside WSL and fail when WSL fails", async () => {
  let answer = { stdout: "file" };
  await withFakeWsl(() => answer, async (fake) => {
    const uncFile = "\\\\wsl.localhost\\Ubuntu\\srv\\a";
    assert.equal(await evaluateConditionWithWsl(uncFile, "fileExists"), true);
    assert.equal(await evaluateConditionWithWsl(uncFile, "dirExists"), false);
    assert.equal(await evaluateConditionWithWsl("\\\\wsl$\\Debian\\srv", "fileExists"), true);
    assert.equal(fake.calls[2].distro, "Debian");
    answer = { stdout: "none" };
    assert.equal(await evaluateConditionWithWsl(uncFile, "fileExists"), false);
    assert.equal(await evaluateConditionWithWsl("", "fileExists"), false);
    // ifElse has no "wsl" option: "/x" stays a Windows path and is checked without WSL.
    assert.equal(await evaluateConditionWithWsl("/surely-missing-shellforge/a", "fileExists"), false);
    assert.equal(await evaluateConditionWithWsl("/mnt/z/surely-missing", "dirExists"), false);
    assert.equal(await evaluateConditionWithWsl("a", "eq", "a"), true);
    assert.equal(fake.calls.length, 4);

    answer = { exitCode: 1, stderr: "WSL_E_DISTRO_NOT_FOUND" };
    await assert.rejects(evaluateConditionWithWsl(uncFile, "fileExists"), /ifElse: WSL distro "Ubuntu" was not found/);
    // Real wsl.exe prints it on stdout and exits with 0xFFFFFFFF.
    answer = { exitCode: 4294967295, stdout: "Código de erro: Wsl/Service/WSL_E_DISTRO_NOT_FOUND\r\n" };
    await assert.rejects(evaluateConditionWithWsl(uncFile, "fileExists"), /ifElse: WSL distro "Ubuntu" was not found/);
  });
});

test("fileExists on a WSL path limits the check with a timeout", { skip: WINDOWS_PATHS }, async (t) => {
  const wslFileOps = require("../wsl/wslFileOps");
  const { WSL_PATH_CHECK_TIMEOUT_MS } = require("../pathTypeCheck");
  const seen = [];
  t.mock.method(wslFileOps, "readPathTypeInWsl", async (_target, _prefix, options) => {
    seen.push(options);
    return "file";
  });

  assert.equal(await evaluateConditionWithWsl("\\\\wsl.localhost\\Ubuntu\\srv\\a", "fileExists"), true);
  assert.deepEqual(seen, [{ timeoutMs: WSL_PATH_CHECK_TIMEOUT_MS }]);
  assert.equal(WSL_PATH_CHECK_TIMEOUT_MS, 60_000);
});

test("ifElse runs the branch picked by a WSL path check", async () => {
  await withFakeWsl(() => ({ stdout: "dir" }), async () => {
    const ran = [];
    const resources = { runSteps: async (_resources, steps) => ran.push(...steps.map((step) => step.name)) };
    await handleIfElse(
      resources,
      { action: "ifElse", condition: { and: [{ left: "\\\\wsl$\\Ubuntu\\srv", operator: "dirExists" }, { not: { left: "\\\\wsl$\\Ubuntu\\srv", operator: "fileExists" } }] }, then: [{ name: "then" }], else: [{ name: "else" }] },
      () => {},
      {}
    );
    assert.deepEqual(ran, ["then"]);
  });
});
