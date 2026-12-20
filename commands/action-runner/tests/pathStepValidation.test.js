"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const { normalizeSteps } = require("../normalizeSteps");

function validate(step) {
  return normalizeSteps({ steps: [step] }, "demo");
}

const ABSOLUTE = path.join(os.tmpdir(), "shellforge-validation", "x");

test("path steps require their fields", () => {
  assert.throws(() => validate({ action: "listPaths", path: ABSOLUTE }), /missing required field "storeAs"/);
  assert.throws(() => validate({ action: "listPaths", storeAs: "x" }), /missing required field "path"/);
  assert.throws(() => validate({ action: "copyPath", from: ABSOLUTE }), /missing required field "to"/);
  assert.throws(() => validate({ action: "deletePath" }), /missing required field "path"/);
  assert.throws(() => validate({ action: "createDir", path: "" }), /missing required field "path"/);
});

test("path steps accept valid configs, including templated paths", () => {
  assert.doesNotThrow(() => validate({ action: "createDir", path: "{{context.root}}\\out", storeAs: "dir" }));
  assert.doesNotThrow(() => validate({ action: "deletePath", path: ABSOLUTE, recursive: true, optional: true }));
  assert.doesNotThrow(() => validate({ action: "deletePath", path: "{{context.entry.path}}" }));
  assert.doesNotThrow(() =>
    validate({ action: "copyPath", from: ABSOLUTE, to: "{{context.to}}", exclude: ["node_modules", "*.log"], overwrite: false })
  );
  assert.doesNotThrow(() =>
    validate({ action: "listPaths", path: ABSOLUTE, storeAs: "x", pattern: "*.md", type: "file", recursive: true, maxDepth: 3 })
  );
  assert.doesNotThrow(() => validate({ action: "listPaths", path: ABSOLUTE, storeAs: "x", contains: ".git", type: "dir" }));
});

test("path fields must be strings", () => {
  assert.throws(() => validate({ action: "createDir", path: 5 }), /createDir "path" must be a path string/);
  assert.throws(() => validate({ action: "copyPath", from: ABSOLUTE, to: ["x"] }), /copyPath "to" must be a path string/);
});

test("boolean options must be literal booleans", () => {
  assert.throws(() => validate({ action: "deletePath", path: ABSOLUTE, recursive: "true" }), /deletePath "recursive" must be a boolean/);
  assert.throws(() => validate({ action: "copyPath", from: ABSOLUTE, to: ABSOLUTE, overwrite: "{{context.x}}" }), /"overwrite" must be a boolean/);
  assert.throws(() => validate({ action: "listPaths", path: ABSOLUTE, storeAs: "x", optional: 1 }), /"optional" must be a boolean/);
  assert.throws(() => validate({ action: "writeFile", path: ABSOLUTE, content: "x", append: "yes" }), /"append" must be a boolean/);
});

test("writeFile still loads a non-boolean backupIfExists (it has always counted as false)", () => {
  assert.doesNotThrow(() => validate({ action: "writeFile", path: ABSOLUTE, content: "x", backupIfExists: "true" }));
});

test("writeFile append can't be combined with backupIfExists", () => {
  assert.doesNotThrow(() => validate({ action: "writeFile", path: ABSOLUTE, content: "x", append: true }));
  assert.throws(
    () => validate({ action: "writeFile", path: ABSOLUTE, content: "x", append: true, backupIfExists: true }),
    /"append" can't be combined with "backupIfExists"/
  );
});

test("deletePath rejects relative and protected literal paths at load time", () => {
  assert.throws(() => validate({ action: "deletePath", path: "cache\\x" }), /must be a full path/);
  if (process.platform === "win32") {
    // Drive-relative: Windows would put it on the current drive.
    assert.throws(() => validate({ action: "deletePath", path: "\\tmp\\x" }), /must be a full path/);
    assert.throws(() => validate({ action: "deletePath", path: "/tmp/x" }), /must be a full path/);
    // With "wsl": true, "/..." is a WSL path: allowed below a top-level folder, refused at the top.
    assert.doesNotThrow(() => validate({ action: "deletePath", path: "/tmp/x", wsl: true }));
    assert.throws(() => validate({ action: "deletePath", path: "/tmp", wsl: true }), /top-level WSL folder/);
  }
  assert.throws(() => validate({ action: "deletePath", path: os.homedir() }), /home folder/);
  assert.throws(() => validate({ action: "deletePath", path: path.parse(process.cwd()).root }), /drive or share root/);
});

test("copyPath exclude must be a list of names without separators", () => {
  for (const exclude of ["node_modules", [""], ["a/b"], ["a\\b"], [1], [" node_modules"], ["*.log "]]) {
    assert.throws(() => validate({ action: "copyPath", from: ABSOLUTE, to: ABSOLUTE, exclude }), /"exclude" must be a list/);
  }
});

test("listPaths option rules", () => {
  const base = { action: "listPaths", path: ABSOLUTE, storeAs: "x" };
  assert.throws(() => validate({ ...base, pattern: "sub/*.md" }), /"pattern" must be a file or folder name pattern/);
  assert.throws(() => validate({ ...base, type: "folder" }), /"type" must be one of: file, dir, any/);
  assert.doesNotThrow(() => validate({ ...base, type: "" }));
  assert.throws(() => validate({ ...base, maxDepth: 2 }), /"maxDepth" requires "recursive": true/);
  for (const maxDepth of [0, 101, 1.5, "2"]) {
    assert.throws(() => validate({ ...base, recursive: true, maxDepth }), /"maxDepth" must be a whole number from 1 to 100/);
  }
  for (const contains of ["*.git", ".", ".."]) {
    assert.throws(() => validate({ ...base, contains }), /"contains" must be one exact file or folder name/);
  }
  assert.throws(() => validate({ ...base, contains: ".git", type: "file" }), /can't be used with "type": "file"/);
});

test("path steps accept retry, except copyPath with overwrite false", () => {
  const retry = { times: 2 };
  for (const step of [
    { action: "createDir", path: ABSOLUTE },
    { action: "deletePath", path: ABSOLUTE },
    { action: "listPaths", path: ABSOLUTE, storeAs: "x" },
    { action: "copyPath", from: ABSOLUTE, to: ABSOLUTE },
  ]) {
    assert.doesNotThrow(() => validate({ ...step, retry }));
  }
  assert.throws(
    () => validate({ action: "copyPath", from: ABSOLUTE, to: ABSOLUTE, overwrite: false, retry }),
    /copyPath can't use "retry" with "overwrite": false/
  );
});

test("path steps do not accept secret", () => {
  assert.throws(() => validate({ action: "listPaths", path: ABSOLUTE, storeAs: "x", secret: true }), /"secret" is only supported on/);
});
