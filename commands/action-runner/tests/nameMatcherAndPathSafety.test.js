"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { buildNameMatcher, buildAnyNameMatcher, hasPathSeparator } = require("../nameMatcher");
const { findProtectedPathIssue } = require("../pathSafety");

test("buildNameMatcher matches whole names with * and ?", () => {
  const matches = buildNameMatcher("*plan*.md");
  assert.equal(matches("IMPLEMENTATION_PLAN.md"), true);
  assert.equal(matches("plan.md"), true);
  assert.equal(matches("plan.md.bak"), false);
  assert.equal(matches("notes.md"), false);

  const single = buildNameMatcher("file?.txt");
  assert.equal(single("file1.txt"), true);
  assert.equal(single("file12.txt"), false);
});

test("buildNameMatcher treats regex characters literally", () => {
  const matches = buildNameMatcher("a+b(1).[x]$");
  assert.equal(matches("a+b(1).[x]$"), true);
  assert.equal(matches("aab(1).[x]$"), false);
  assert.equal(buildNameMatcher("*.log")("errorXlog"), false);
});

test("buildNameMatcher is case-insensitive unless caseSensitive", () => {
  assert.equal(buildNameMatcher("readme.md")("README.MD"), true);
  assert.equal(buildNameMatcher("readme.md", true)("README.MD"), false);
});

test("buildAnyNameMatcher matches any pattern and nothing for an empty list", () => {
  const isExcluded = buildAnyNameMatcher(["node_modules", "*.log"]);
  assert.equal(isExcluded("node_modules"), true);
  assert.equal(isExcluded("debug.log"), true);
  assert.equal(isExcluded("src"), false);
  assert.equal(buildAnyNameMatcher([])("anything"), false);
});

test("hasPathSeparator detects both separators", () => {
  assert.equal(hasPathSeparator("a/b"), true);
  assert.equal(hasPathSeparator("a\\b"), true);
  assert.equal(hasPathSeparator("a.b"), false);
});

const HOME = path.resolve("/safety-test/Users/alice");
const OPTIONS = {
  homeDir: HOME,
  env: { SystemRoot: path.resolve("/safety-test/Windows"), ProgramFiles: path.resolve("/safety-test/Program Files") },
  platform: process.platform,
};

test("findProtectedPathIssue refuses roots", () => {
  assert.match(findProtectedPathIssue(path.parse(process.cwd()).root, OPTIONS), /drive or share root/);
});

test("findProtectedPathIssue refuses the home folder and every folder above it", () => {
  assert.match(findProtectedPathIssue(HOME, OPTIONS), /home folder/);
  assert.match(findProtectedPathIssue(`${HOME}${path.sep}`, OPTIONS), /home folder/);
  assert.match(findProtectedPathIssue(path.dirname(HOME), OPTIONS), /home folder/);
  assert.equal(findProtectedPathIssue(path.join(HOME, ".cache", "yarn"), OPTIONS), null);
});

test("findProtectedPathIssue refuses system folders but not folders inside them", () => {
  assert.match(findProtectedPathIssue(path.resolve("/safety-test/Windows"), OPTIONS), /system folder/);
  assert.match(findProtectedPathIssue(path.resolve("/safety-test/Program Files"), OPTIONS), /system folder/);
  assert.equal(findProtectedPathIssue(path.resolve("/safety-test/Windows/Temp/x"), OPTIONS), null);
});

test("findProtectedPathIssue reads env names case-insensitively", () => {
  const options = { ...OPTIONS, env: { SYSTEMROOT: path.resolve("/safety-test/Windows") } };
  assert.match(findProtectedPathIssue(path.resolve("/safety-test/Windows"), options), /system folder/);
});

test("findProtectedPathIssue compares case-insensitively on Windows", () => {
  const options = { ...OPTIONS, platform: "win32" };
  assert.match(findProtectedPathIssue(HOME.toUpperCase(), options), /home folder/);
});

test("findProtectedPathIssue uses the real home folder by default", () => {
  assert.match(findProtectedPathIssue(require("node:os").homedir()), /home folder/);
});
