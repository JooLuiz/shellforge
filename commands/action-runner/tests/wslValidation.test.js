"use strict";

// Load-time checks for WSL paths: wsl, wslDistro, timeout, deletePath on WSL paths, copyPath
// locations, excludes.

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");
const { findStepWslOptionsIssue } = require("../wslStepOptionsValidator");
const { findDeletePathIssue } = require("../pathStepValidators");
const { setWslPlatformForTests } = require("../wsl/wslPaths");
const { WINDOWS_PATHS } = require("./platformSkip");

function validate(step) {
  return normalizeSteps({ steps: [step] }, "wsl-action");
}

function onWindows(t) {
  setWslPlatformForTests("win32");
  t.after(() => setWslPlatformForTests(null));
}

test("wslDistro is accepted on file steps with WSL paths and templates", (t) => {
  onWindows(t);
  const steps = [
    { action: "createDir", path: "/srv/x", wslDistro: "Ubuntu" },
    { action: "listPaths", path: "/srv", storeAs: "x", wslDistro: "Ubuntu-22.04" },
    { action: "copyPath", from: "/a/b", to: "/c/d", wslDistro: "Ubuntu" },
    { action: "deletePath", path: "/srv/x", wslDistro: "Ubuntu" },
    { action: "readFile", path: "/srv/a.txt", storeAs: "x", wslDistro: "Ubuntu" },
    { action: "writeFile", path: "/srv/a.txt", content: "x", wslDistro: "Ubuntu" },
    { action: "apiRequest", url: "https://x.test", saveTo: "/srv/a.bin", wslDistro: "Ubuntu" },
    { action: "readFile", path: "{{context.file}}", storeAs: "x", wslDistro: "Ubuntu" },
    { action: "readFile", path: "/srv/a", storeAs: "x", wslDistro: "{{context.distro}}" },
    { action: "readFile", path: "/srv/a", storeAs: "x", wslDistro: "" },
  ];
  for (const step of steps) {
    assert.doesNotThrow(() => validate(step), JSON.stringify(step));
  }
});

test("wslDistro is refused in the wrong place or with a bad name", (t) => {
  onWindows(t);
  const cases = [
    [{ action: "shell", command: "x", wslDistro: "Ubuntu" }, /"wsl" and "wslDistro" are only supported on listPaths, copyPath/],
    [{ action: "shell", command: "x", wsl: true }, /are only supported on/],
    [{ action: "apiRequest", url: "https://x.test", wslDistro: "Ubuntu" }, /require "saveTo" or "saveToDir"/],
    [{ action: "createDir", path: "/srv", wslDistro: "a b" }, /must be a WSL distro name/],
    [{ action: "createDir", path: "C:\\srv", wslDistro: "Ubuntu" }, /only applies to WSL paths/],
    [{ action: "copyPath", from: "/a/b", to: "\\\\wsl$\\Debian\\c", wslDistro: "Ubuntu" }, /doesn't match the distro/],
  ];
  for (const [step, pattern] of cases) {
    assert.throws(() => validate(step), pattern);
  }
  assert.equal(findStepWslOptionsIssue({ action: "readFile", path: "/x" }), null);
});

test("wsl opts in to WSL paths and is checked like wslDistro", (t) => {
  onWindows(t);
  const accepted = [
    { action: "createDir", path: "/srv/x", wsl: true },
    { action: "createDir", path: "/mnt/c/x", wsl: true },
    { action: "createDir", path: "C:\\x", wsl: false },
    { action: "createDir", path: "/x/y" },
    { action: "apiRequest", url: "https://x.test", saveToDir: "/srv", fileName: "a.bin", wsl: true },
  ];
  for (const step of accepted) {
    assert.doesNotThrow(() => validate(step), JSON.stringify(step));
  }

  const cases = [
    [{ action: "createDir", path: "C:\\srv", wsl: true }, /"wsl" only applies to WSL paths/],
    [{ action: "createDir", path: "relative/x", wsl: true }, /"wsl" only applies to WSL paths/],
    [{ action: "createDir", path: "/srv/x", wsl: "yes" }, /"wsl" must be true or false/],
    [{ action: "createDir", path: "/srv/x", wsl: false, wslDistro: "Ubuntu" }, /can't be used with "wsl": false/],
    [{ action: "apiRequest", url: "https://x.test", wsl: true }, /require "saveTo" or "saveToDir"/],
  ];
  for (const [step, pattern] of cases) {
    assert.throws(() => validate(step), pattern);
  }
});

test("timeout on the path and file steps must be a positive whole number", (t) => {
  onWindows(t);
  assert.doesNotThrow(() => validate({ action: "readFile", path: "/srv/a", storeAs: "x", wsl: true, timeout: 5000 }));
  for (const timeout of [0, -1, 1.5, "100"]) {
    assert.throws(
      () => validate({ action: "createDir", path: "/srv/x", wsl: true, timeout }),
      /"timeout" must be a positive whole number/
    );
  }
  assert.equal(findStepWslOptionsIssue({ action: "apiRequest", url: "https://x.test", timeout: 0 }), null);
});

test("deletePath load-time rules for WSL and /mnt paths", { skip: WINDOWS_PATHS }, (t) => {
  onWindows(t);
  const optIn = { wsl: true };
  assert.equal(findDeletePathIssue("/home/me/.cache/npm", optIn), null);
  assert.match(findDeletePathIssue("/home/me", optIn), /deletePath refusing to delete a home folder: "\/home\/me"/);
  assert.match(findDeletePathIssue("\\\\wsl$\\Ubuntu\\usr"), /top-level WSL folder/);
  assert.match(findDeletePathIssue("/mnt/c", optIn), /drive or share root/);
  assert.match(findDeletePathIssue("relative\\x"), /or a WSL path/);
  assert.equal(findDeletePathIssue("{{context.target}}"), null);
  // Without the opt-in, "/home/me/x" is a Windows path without a drive letter, as before.
  assert.match(findDeletePathIssue("/home/me/x"), /must be a full path with a drive letter/);
  assert.throws(() => validate({ action: "deletePath", path: "/", wsl: true }), /WSL root folder/);
});

test("copyPath literal paths must be in the same place", (t) => {
  onWindows(t);
  assert.throws(
    () => validate({ action: "copyPath", from: "C:\\a", to: "\\\\wsl$\\Ubuntu\\b" }),
    /can't copy between Windows and WSL \(Ubuntu\) paths/
  );
  assert.throws(
    () => validate({ action: "copyPath", from: "\\\\wsl$\\Ubuntu\\a", to: "\\\\wsl$\\Debian\\b" }),
    /WSL \(Ubuntu\) and WSL \(Debian\)/
  );
  assert.doesNotThrow(() => validate({ action: "copyPath", from: "\\\\wsl$\\Ubuntu\\a", to: "/b/c", wsl: true }));
  assert.doesNotThrow(() => validate({ action: "copyPath", from: "C:\\a", to: "/b/c" }));
  assert.doesNotThrow(() => validate({ action: "copyPath", from: "/mnt/c/a", to: "D:\\b" }));
  assert.doesNotThrow(() => validate({ action: "copyPath", from: "{{context.src}}", to: "/b/c", wsl: true }));
});

test("copyPath exclude patterns can't hold control characters", () => {
  assert.throws(() => validate({ action: "copyPath", from: "C:\\a", to: "C:\\b", exclude: ["a\nb"] }), /"exclude" must be a list/);
});
