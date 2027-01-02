"use strict";

// The path steps' WSL branch with a fake wsl.exe: what each sends and how results and errors map.

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleCreateDir } = require("../handlers/createDirHandler");
const { handleListPaths } = require("../handlers/listPathsHandler");
const { handleCopyPath } = require("../handlers/copyPathHandler");
const { handleDeletePath } = require("../handlers/deletePathHandler");
const { parseRecords } = require("../wsl/wslListPaths");
const { toTarPattern } = require("../wsl/wslCopyPath");
const { WSL_EXIT_CODES } = require("../wsl/wslExitCodes");
const { isNotRetryable } = require("../stepRetry");
const { withFakeWsl, runHandler } = require("./wslFakeLauncher");
const { WINDOWS_PATHS } = require("./platformSkip");

const record = (...fields) => `${fields.join("\t")}\0`;

test("createDir sends the path and distro and reports created or existing folders", async () => {
  let answer = "created";
  await withFakeWsl(() => ({ stdout: answer }), async (fake) => {
    const created = await runHandler(handleCreateDir, { wsl: true, path: "\\\\wsl.localhost\\Ubuntu\\srv\\x", storeAs: "dir" });
    assert.equal(fake.calls[0].env.SFW_PATH, "/srv/x");
    assert.equal(fake.calls[0].distro, "Ubuntu");
    assert.equal(created.context.dir, "\\\\wsl.localhost\\Ubuntu\\srv\\x");
    assert.deepEqual(created.lines, ["Created folder \\\\wsl.localhost\\Ubuntu\\srv\\x", "Stored folder path in context.dir"]);

    answer = "existed";
    const existing = await runHandler(handleCreateDir, { wsl: true, path: "/srv/x", wslDistro: "Debian" });
    assert.equal(fake.calls[1].distro, "Debian");
    assert.deepEqual(existing.lines, ["Folder already exists: /srv/x"]);
  });
});

test("createDir wraps WSL errors like Windows ones", { skip: WINDOWS_PATHS }, async () => {
  await withFakeWsl(() => ({ exitCode: WSL_EXIT_CODES.EEXIST, stderr: "File exists" }), async () => {
    await assert.rejects(
      runHandler(handleCreateDir, { wsl: true, path: "/srv/file" }),
      (error) => error.message === '[Action Runner] createDir: can\'t create "/srv/file": EEXIST: File exists' && isNotRetryable(error)
    );
  });
  await withFakeWsl(() => ({ exitCode: WSL_EXIT_CODES.EACCES, stderr: "Permission denied" }), async () => {
    await assert.rejects(runHandler(handleCreateDir, { wsl: true, path: "/srv/x" }), (error) => error.code === "EACCES" && !isNotRetryable(error));
  });
  await assert.rejects(runHandler(handleCreateDir, { wsl: true, path: "C:\\x", wslDistro: "Ubuntu" }), (error) =>
    /"wslDistro" only applies to WSL paths/.test(error.message) && isNotRetryable(error)
  );
});

test("listPaths parses find records, filters in Node and keeps the user's path form", async () => {
  const stdout = [
    record("E", "d", "d", "repoA"),
    record("E", "d", "d", "repoB"),
    record("E", "f", "f", "a.TXT"),
    record("E", "l", "d", "linkDir"),
    record("E", "l", "N", "broken"),
    record("E", "s", "s", "socket"),
    record("E", "f", "f", "tab\tname"),
    record("C", "d", "repoA/.git"),
    record("C", "N", "repoB/.git"),
  ].join("");

  await withFakeWsl(() => ({ stdout, stderr: "find: '/srv/locked': Permission denied\n" }), async (fake) => {
    const all = await runHandler(handleListPaths, { wsl: true, path: "/srv", storeAs: "all" });
    assert.deepEqual(all.context.all.map((entry) => `${entry.relativePath}:${entry.type}`), [
      "a.TXT:file", "linkDir:dir", "repoA:dir", "repoB:dir", "tab\tname:file",
    ]);
    assert.ok(all.lines.includes("Skipped unreadable folder: find: '/srv/locked': Permission denied"));
    assert.equal(fake.calls[0].env.SFW_MAX_DEPTH, "1");
    assert.equal(fake.calls[0].env.SFW_CONTAINS, undefined);

    const repos = await runHandler(handleListPaths, {
      path: "\\\\wsl$\\Ubuntu\\srv", contains: ".git", recursive: true, storeAs: "repos",
    });
    assert.deepEqual(repos.context.repos, [{ path: "\\\\wsl$\\Ubuntu\\srv\\repoA", name: "repoA", type: "dir", relativePath: "repoA" }]);
    assert.equal(fake.calls[1].env.SFW_MAX_DEPTH, undefined);
    assert.equal(fake.calls[1].env.SFW_CONTAINS, ".git");

    await runHandler(handleListPaths, { wsl: true, path: "/srv", contains: "[a]", storeAs: "x" });
    assert.equal(fake.calls[2].env.SFW_CONTAINS, "\\[a\\]");
  });
});

test("listPaths logs only find's messages and sorts in the shown form", async () => {
  const stdout = [record("E", "f", "f", "a0"), record("E", "f", "f", "a/b"), record("E", "d", "d", "a")].join("");
  const stderr = "wsl: Failed to configure network\nfind: '/srv/x': Permission denied\n";

  await withFakeWsl(() => ({ stdout, stderr }), async () => {
    const posix = await runHandler(handleListPaths, { wsl: true, path: "/srv", recursive: true, storeAs: "x" });
    assert.deepEqual(posix.context.x.map((entry) => entry.relativePath), ["a", "a/b", "a0"]);
    assert.deepEqual(posix.lines.filter((line) => line.startsWith("Skipped")), [
      "Skipped unreadable folder: find: '/srv/x': Permission denied",
    ]);

    // "\" sorts after digits, like the Windows walk of the same tree.
    const unc = await runHandler(handleListPaths, { path: "\\\\wsl$\\Ubuntu\\srv", recursive: true, storeAs: "x" });
    assert.deepEqual(unc.context.x.map((entry) => entry.relativePath), ["a", "a0", "a\\b"]);
  });
});

test("parseRecords ignores empty and unknown records", () => {
  const parsed = parseRecords(Buffer.from(`${record("E", "d", "d", "a")}${record("X", "junk")}${record("C", "L", "a/.git")}`));
  assert.deepEqual(parsed.entries, [{ relativePath: "a", type: "dir" }]);
  assert.equal(parsed.containingFolders.size, 0);
});

test("listPaths maps a missing folder, optional and errors", async () => {
  await withFakeWsl(() => ({ exitCode: WSL_EXIT_CODES.ENOENT }), async () => {
    assert.deepEqual((await runHandler(handleListPaths, { wsl: true, path: "/srv", optional: true, storeAs: "x" })).context.x, []);
    await assert.rejects(runHandler(handleListPaths, { wsl: true, path: "/srv", storeAs: "x" }), /listPaths: folder not found: "\/srv"/);
  });
  await withFakeWsl(() => ({ exitCode: WSL_EXIT_CODES.ENOTDIR, stderr: "Not a directory" }), async () => {
    await assert.rejects(runHandler(handleListPaths, { wsl: true, path: "/srv", storeAs: "x" }), (error) => error.code === "ENOTDIR" && isNotRetryable(error));
  });
});

test("copyPath sends escaped excludes and overwrite and reports the copy", async () => {
  await withFakeWsl(() => ({ stdout: "dir" }), async (fake) => {
    const copied = await runHandler(handleCopyPath, {
      wsl: true, from: "\\\\wsl.localhost\\Ubuntu\\src", to: "/dst", exclude: ["node_modules", "[x]", "a"], storeAs: "to",
    });
    const { env, distro } = fake.calls[0];
    assert.equal(distro, "Ubuntu", "a UNC distro applies to the other path");
    assert.equal(env.SFW_FROM, "/src");
    assert.equal(env.SFW_TO, "/dst");
    assert.equal(env.SFW_OVERWRITE, "1");
    assert.equal(env.SFW_EXCLUDE, "node_modules\n\\[x\\]\na");
    assert.equal(copied.context.to, "/dst");
    assert.equal(copied.lines[0], "Copied dir \\\\wsl.localhost\\Ubuntu\\src to /dst");

    await runHandler(handleCopyPath, { wsl: true, from: "/a", to: "/b", overwrite: false });
    assert.equal(fake.calls[1].env.SFW_OVERWRITE, "0");
    assert.equal(fake.calls[1].env.SFW_EXCLUDE, "");
  });
  assert.equal(toTarPattern("a\\b[c]"), "a\\\\b\\[c\\]");
});

test("copyPath maps WSL failures to the Windows messages", async () => {
  const expectations = [
    [{ exitCode: WSL_EXIT_CODES.ENOENT, stderr: "source not found" }, (e) => e.message === '[Action Runner] copyPath: source not found: "/a"' && !isNotRetryable(e)],
    [{ exitCode: WSL_EXIT_CODES.REFUSED, stderr: 'wsl: Failed to configure network\ndestination already exists: "/b"\n' }, (e) => e.message === '[Action Runner] copyPath: destination already exists: "/b"' && isNotRetryable(e)],
    [{ exitCode: WSL_EXIT_CODES.COPY_SHAPE, stderr: "ERR_FS_CP_EINVAL: into itself" }, (e) => e.code === "ERR_FS_CP_EINVAL" && /can't copy to "\/b"/.test(e.message) && isNotRetryable(e)],
    [{ exitCode: WSL_EXIT_CODES.ENOENT, stderr: "mkdir: No such file or directory" }, (e) => e.code === "ENOENT" && !isNotRetryable(e)],
    [{ exitCode: WSL_EXIT_CODES.MISSING_TOOL, stderr: "tar is not installed" }, (e) => /tar is not installed/.test(e.message) && isNotRetryable(e)],
  ];

  for (const [answer, check] of expectations) {
    await withFakeWsl(() => answer, async () => {
      await assert.rejects(runHandler(handleCopyPath, { wsl: true, from: "/a", to: "/b" }), check);
    });
  }
});

test("copyPath refuses copies between Windows and WSL or between distros", async () => {
  await withFakeWsl(() => ({}), async (fake) => {
    await assert.rejects(runHandler(handleCopyPath, { from: "C:\\a", to: "\\\\wsl$\\Ubuntu\\b" }), (error) =>
      /copying between Windows and WSL \(Ubuntu\) paths isn't supported/.test(error.message) && isNotRetryable(error)
    );
    await assert.rejects(runHandler(handleCopyPath, { wsl: true, from: "C:\\a", to: "/b" }), (error) =>
      /"wsl" only applies to WSL paths/.test(error.message) && isNotRetryable(error)
    );
    await assert.rejects(runHandler(handleCopyPath, { wsl: true, from: "\\\\wsl$\\Ubuntu\\a", to: "\\\\wsl$\\Debian\\b" }), /WSL \(Ubuntu\) and WSL \(Debian\)/);
    await assert.rejects(runHandler(handleCopyPath, { wsl: true, from: "/a", to: "/b", exclude: ["a\nb"] }), /control characters/);
    assert.equal(fake.calls.length, 0);
  });
});

test("deletePath on WSL paths: results, optional, guard and errors", async () => {
  let answer = { stdout: "dir" };
  await withFakeWsl(() => answer, async (fake) => {
    const deleted = await runHandler(handleDeletePath, { wsl: true, path: "/srv/x", recursive: true, storeAs: "d" });
    assert.deepEqual(deleted.context.d, { path: "/srv/x", deleted: true, type: "dir" });
    assert.equal(fake.calls[0].env.SFW_RECURSIVE, "1");

    answer = { exitCode: WSL_EXIT_CODES.ENOENT, stderr: "path not found" };
    const skipped = await runHandler(handleDeletePath, { wsl: true, path: "/srv/x", optional: true, storeAs: "d" });
    assert.deepEqual(skipped.context.d, { path: "/srv/x", deleted: false, type: null });
    assert.equal(fake.calls[1].env.SFW_RECURSIVE, "0");
    await assert.rejects(runHandler(handleDeletePath, { wsl: true, path: "/srv/x" }), /deletePath: path not found: "\/srv\/x"/);

    answer = { exitCode: WSL_EXIT_CODES.ENOTEMPTY, stderr: "Directory not empty" };
    await assert.rejects(runHandler(handleDeletePath, { wsl: true, path: "/srv/x" }), (error) => /folder is not empty/.test(error.message) && isNotRetryable(error));

    answer = { exitCode: WSL_EXIT_CODES.REFUSED, stderr: "refusing to delete the home folder or a folder that contains it\n" };
    await assert.rejects(runHandler(handleDeletePath, { wsl: true, path: "/srv/link/me" }), (error) =>
      error.message === '[Action Runner] deletePath: refusing to delete the home folder or a folder that contains it: "/srv/link/me"' && isNotRetryable(error)
    );

    answer = { exitCode: WSL_EXIT_CODES.EACCES, stderr: "Permission denied" };
    await assert.rejects(runHandler(handleDeletePath, { wsl: true, path: "/srv/x" }), (error) => error.code === "EACCES" && /can't delete/.test(error.message));

    const callsBefore = fake.calls.length;
    await assert.rejects(runHandler(handleDeletePath, { wsl: true, path: "/home/me" }), (error) => /home folder: "\/home\/me"/.test(error.message) && isNotRetryable(error));
    assert.equal(fake.calls.length, callsBefore, "the static guard runs before WSL");
  });
});

test("deletePath translates /mnt/<drive> paths and applies the Windows guard", { skip: WINDOWS_PATHS }, async () => {
  await withFakeWsl(() => ({}), async (fake) => {
    await assert.rejects(runHandler(handleDeletePath, { wsl: true, path: "/mnt/c" }), /drive or share root/);
    assert.equal(fake.calls.length, 0);
  });
});
