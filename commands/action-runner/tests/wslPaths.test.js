"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const {
  classifyPath,
  stepUsesWsl,
  findWslOptionIssue,
  isWslPath,
  resolveFileTarget,
  findWslDistroIssue,
  formatWslPath,
  displayPath,
  describeLocation,
  normalizePosixPath,
  toWindowsDrivePath,
} = require("../wsl/wslPaths");
const { findWslDeletePathIssue } = require("../wsl/wslPathSafety");

const WIN = "win32";

const OPT_IN = { useWsl: true };

test("on Windows a single leading / is a WSL path only when the step opts in", () => {
  assert.deepEqual(classifyPath("/home/me/../you/./x/", WIN, OPT_IN), {
    kind: "wsl", path: "/home/you/x", distro: null, style: "posix", uncHost: null,
  });
  assert.equal(classifyPath("/", WIN, OPT_IN).path, "/");
  assert.equal(isWslPath("/home/me", WIN, OPT_IN), true);
  assert.equal(isWslPath(42, WIN, OPT_IN), false);
  // Without the opt-in "/x" keeps its Windows meaning: the current drive's root.
  assert.deepEqual(classifyPath("/videos/x", WIN), { kind: "native", path: path.resolve("/videos/x") });
  assert.equal(isWslPath("/home/me", WIN), false);
});

test("stepUsesWsl is wsl: true or a non-empty wslDistro", () => {
  assert.equal(stepUsesWsl({ wsl: true }), true);
  assert.equal(stepUsesWsl({ wslDistro: "Ubuntu" }), true);
  assert.equal(stepUsesWsl({ wsl: false }), false);
  assert.equal(stepUsesWsl({ wslDistro: "" }), false);
  assert.equal(stepUsesWsl(undefined), false);
});

test("on Windows \\\\wsl.localhost and \\\\wsl$ paths are WSL paths and name their distro", () => {
  assert.deepEqual(classifyPath("\\\\wsl.localhost\\Ubuntu\\home\\me", WIN), {
    kind: "wsl", path: "/home/me", distro: "Ubuntu", style: "unc", uncHost: "wsl.localhost",
  });
  assert.equal(classifyPath("//wsl$/Debian/srv/", WIN).path, "/srv");
  assert.equal(classifyPath("\\\\wsl$\\Debian", WIN).path, "/");
});

test("on Windows /mnt/<drive> paths become Windows drive paths when the step opts in", () => {
  const target = classifyPath("/mnt/c/Users/me", WIN, OPT_IN);
  assert.equal(target.kind, "native");
  assert.equal(target.fromMnt, true);
  assert.equal(target.path, path.resolve("C:\\Users\\me"));
  assert.equal(toWindowsDrivePath("/mnt/d"), "D:\\");
  assert.equal(toWindowsDrivePath("/mnt/wsl/x"), null);
  assert.equal(classifyPath("/mnt/C/x", WIN, OPT_IN).kind, "wsl", "drive mounts are lowercase");
  assert.equal(classifyPath("/mnt/c/x", WIN).fromMnt, undefined, "no translation without the opt-in");
});

test("Windows paths, UNC shares and \\tmp stay Windows paths", () => {
  for (const rawPath of ["C:\\x", "\\\\server\\share\\x", "\\tmp\\x", "relative\\x"]) {
    assert.equal(classifyPath(rawPath, WIN, OPT_IN).kind, "native", rawPath);
  }
});

test("on other platforms every path stays as it is", () => {
  assert.deepEqual(classifyPath("/home/me", "linux", OPT_IN), { kind: "native", path: path.resolve("/home/me") });
  assert.deepEqual(resolveFileTarget("/home/me", { wslDistro: "bad name!", platform: "linux" }).target.kind, "native");
});

test("resolveFileTarget applies wsl and wslDistro and reports conflicts", () => {
  assert.equal(resolveFileTarget("/x/y", { platform: WIN }).target.kind, "native");
  assert.equal(resolveFileTarget("/x/y", { wsl: true, platform: WIN }).target.distro, null);
  assert.equal(resolveFileTarget("/x/y", { wslDistro: "Ubuntu-22.04", platform: WIN }).target.distro, "Ubuntu-22.04");
  assert.equal(resolveFileTarget("\\\\wsl$\\Ubuntu\\x", { platform: WIN }).target.distro, "Ubuntu");
  assert.equal(resolveFileTarget("\\\\wsl$\\Ubuntu\\x", { wslDistro: "ubuntu", platform: WIN }).target.distro, "Ubuntu");
  assert.equal(resolveFileTarget("/mnt/c/x", { wsl: true, platform: WIN }).target.fromMnt, true);
  assert.match(resolveFileTarget("\\\\wsl$\\Ubuntu\\x", { wslDistro: "Debian", platform: WIN }).issue, /doesn't match/);
  assert.match(resolveFileTarget("C:\\x", { wslDistro: "Ubuntu", platform: WIN }).issue, /"wslDistro" only applies to WSL paths/);
  assert.match(resolveFileTarget("rel\\x", { wsl: true, platform: WIN }).issue, /"wsl" only applies to WSL paths/);
  assert.match(resolveFileTarget("/x", { wslDistro: "a b", platform: WIN }).issue, /must be a WSL distro name/);
  assert.match(resolveFileTarget("/x", { wsl: false, wslDistro: "Ubuntu", platform: WIN }).issue, /"wsl": false/);
  assert.equal(resolveFileTarget("/x", { wslDistro: "", platform: WIN }).target.kind, "native");
});

test("findWslOptionIssue checks the wsl type, the conflict and the distro name", () => {
  assert.equal(findWslOptionIssue(undefined, undefined), null);
  assert.equal(findWslOptionIssue(true, "Ubuntu"), null);
  assert.match(findWslOptionIssue("true", undefined), /must be true or false/);
  assert.match(findWslOptionIssue(false, "Ubuntu"), /can't be used with "wsl": false/);
  assert.match(findWslOptionIssue(true, "a b"), /must be a WSL distro name/);
});

test("findWslDistroIssue accepts names, templates and unset values", () => {
  for (const value of [undefined, "", "Ubuntu", "my_distro-2.0", "{{context.distro}}"]) {
    assert.equal(findWslDistroIssue(value), null, String(value));
  }
  for (const value of ["a b", "x/y", 7]) {
    assert.match(findWslDistroIssue(value), /must be a WSL distro name/);
  }
});

test("output paths keep the form the user wrote", () => {
  const unc = classifyPath("\\\\wsl.localhost\\Ubuntu\\home", WIN);
  assert.equal(formatWslPath(unc, "/home/me/x"), "\\\\wsl.localhost\\Ubuntu\\home\\me\\x");
  assert.equal(displayPath(unc), "\\\\wsl.localhost\\Ubuntu\\home");
  assert.equal(displayPath(classifyPath("/srv/x", WIN, OPT_IN)), "/srv/x");
  assert.equal(displayPath({ kind: "native", path: "C:\\x" }), "C:\\x");
});


test("describeLocation names Windows, a distro or the default distro", () => {
  assert.equal(describeLocation({ kind: "native" }), "Windows");
  assert.equal(describeLocation({ kind: "wsl", distro: "Ubuntu" }), "WSL (Ubuntu)");
  assert.equal(describeLocation({ kind: "wsl", distro: null }), "WSL (default distro)");
});

test("normalizePosixPath treats backslashes as separators", () => {
  assert.equal(normalizePosixPath("home\\me\\"), "/home/me");
  assert.equal(normalizePosixPath("//a//b"), "/a/b");
});

test("findWslDeletePathIssue refuses roots, top-level folders, homes and mounts", () => {
  assert.match(findWslDeletePathIssue("/"), /root folder/);
  assert.match(findWslDeletePathIssue("/usr"), /top-level/);
  assert.match(findWslDeletePathIssue("/home/me/.."), /top-level/);
  assert.match(findWslDeletePathIssue("/home/me"), /home folder/);
  assert.match(findWslDeletePathIssue("/mnt/wsl"), /mount folder/);
  assert.match(findWslDeletePathIssue("/mnt/c/Users"), /Windows drive path/);
  for (const allowed of ["/home/me/.cache/x", "/tmp/x", "/mnt/wsl/x", "/usr/local/x"]) {
    assert.equal(findWslDeletePathIssue(allowed), null, allowed);
  }
});
