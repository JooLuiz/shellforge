"use strict";

// Checks only: nothing here deletes anything.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { findProtectedPathIssue, isFullyQualifiedPath } = require("../pathSafety");
const { withTempDir } = require("./pathStepTestUtils");

const isWindows = process.platform === "win32";

test("isFullyQualifiedPath needs a drive letter or a share on Windows", () => {
  for (const good of ["C:\\x", "c:/x", "\\\\server\\share\\x", "//server/share"]) {
    assert.equal(isFullyQualifiedPath(good, "win32"), true, good);
  }
  for (const bad of ["\\tmp", "/tmp", "C:tmp", "tmp", "\\\\server", "", 5]) {
    assert.equal(isFullyQualifiedPath(bad, "win32"), false, String(bad));
  }
  assert.equal(isFullyQualifiedPath("/tmp", "linux"), true);
});

test("findProtectedPathIssue sees through a junction in a parent folder", { skip: !isWindows }, async () => {
  await withTempDir(async (root) => {
    const realRoot = path.join(root, "real");
    const homeDir = path.join(realRoot, "home");
    fs.mkdirSync(homeDir, { recursive: true });
    const alias = path.join(root, "alias");
    fs.symlinkSync(realRoot, alias, "junction");
    const options = { homeDir, env: {}, platform: "win32" };

    assert.match(findProtectedPathIssue(path.join(alias, "home"), options), /home folder/);
    // The junction itself is only unlinked by deletePath, so it is allowed.
    assert.equal(findProtectedPathIssue(alias, options), null);
    assert.equal(findProtectedPathIssue(path.join(alias, "home", "cache"), options), null);
  });
});

test("findProtectedPathIssue sees through a junction to a system folder's parent", { skip: !isWindows }, async () => {
  await withTempDir(async (root) => {
    const systemFolder = path.join(root, "real", "Program Files");
    fs.mkdirSync(systemFolder, { recursive: true });
    fs.symlinkSync(path.join(root, "real"), path.join(root, "alias"), "junction");
    const options = { homeDir: null, env: { ProgramFiles: systemFolder }, platform: "win32" };

    assert.match(findProtectedPathIssue(path.join(root, "alias", "Program Files"), options), /system folder/);
  });
});

test("findProtectedPathIssue resolves a short (8.3) name of a system folder", (t) => {
  const programFiles = process.env.ProgramFiles;
  const shortName = programFiles ? path.join(path.parse(programFiles).root, "PROGRA~1") : null;
  let resolved;
  try {
    resolved = shortName ? fs.realpathSync.native(shortName) : null;
  } catch {
    resolved = null;
  }
  if (!isWindows || !resolved || resolved.toLowerCase() !== programFiles.toLowerCase()) {
    t.skip("8.3 short names are not available here");
    return;
  }

  assert.match(findProtectedPathIssue(shortName), /system folder/);
});
