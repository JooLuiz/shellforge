"use strict";

// Off Windows the "wsl" / "wslDistro" options are accepted and ignored: paths stay native and
// nothing reaches wsl.exe. The platform is injected, so these run on every OS.

const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const { setWslPlatformForTests } = require("../wsl/wslPaths");
const wslFileOps = require("../wsl/wslFileOps");
const { findStepWslOptionsIssue } = require("../wslStepOptionsValidator");
const { evaluateConditionWithWsl } = require("../pathTypeCheck");
const { resolveStepTarget } = require("../handlers/pathStepErrors");

function useLinux(t) {
  setWslPlatformForTests("linux");
  t.after(() => setWslPlatformForTests(null));
}

test("off Windows, steps with wsl / wslDistro pass validation for any path shape", (t) => {
  useLinux(t);
  assert.equal(findStepWslOptionsIssue({ action: "deletePath", path: "/home/x", wsl: true }), null);
  assert.equal(findStepWslOptionsIssue({ action: "copyPath", from: "C:\\x", to: "/tmp/y", wslDistro: "Ubuntu" }), null);
  assert.equal(findStepWslOptionsIssue({ action: "readFile", path: "\\\\wsl.localhost\\U\\x", wsl: true }), null);
});

test("off Windows, a wrong wsl option type is still rejected", (t) => {
  useLinux(t);
  assert.equal(findStepWslOptionsIssue({ action: "deletePath", path: "/home/x", wsl: "yes" }), '"wsl" must be true or false');
});

test("off Windows, ifElse fileExists on a WSL UNC path never runs inside WSL", async (t) => {
  useLinux(t);
  let wslCalls = 0;
  t.mock.method(wslFileOps, "readPathTypeInWsl", async () => {
    wslCalls += 1;
    throw new Error("must not reach wsl.exe");
  });

  assert.equal(await evaluateConditionWithWsl("\\\\wsl.localhost\\U\\x", "fileExists"), false);
  assert.equal(wslCalls, 0);
});

test("off Windows, a path step with wsl: true resolves to a native target", (t) => {
  useLinux(t);
  const target = resolveStepTarget({ path: "/home/x", wsl: true }, "path", "deletePath");
  assert.deepStrictEqual(target, { kind: "native", path: path.resolve("/home/x") });
});

test("off Windows, a wslDistro path step keeps a native absolute path", (t) => {
  useLinux(t);
  const native = path.join(os.tmpdir(), "shellforge-wsl-native");
  const target = resolveStepTarget({ path: native, wslDistro: "Ubuntu" }, "path", "createDir");
  assert.equal(target.kind, "native");
  assert.equal(target.path, path.resolve(native));
});
