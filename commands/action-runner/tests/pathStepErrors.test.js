"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { notRetryablePathError, toPathStepError, resolveStepPath } = require("../handlers/pathStepErrors");

const fsError = (code, message = `${code}: something`) => Object.assign(new Error(message), { code });

test("notRetryablePathError prefixes the action and is not retryable", () => {
  const error = notRetryablePathError("copyPath", "bad input");
  assert.equal(error.message, "[Action Runner] copyPath: bad input");
  assert.equal(error.retryable, false);
});

test("toPathStepError wraps a permanent fs error, keeps its code and cause, and marks it not retryable", () => {
  const original = fsError("ENOTDIR");
  const error = toPathStepError("listPaths", "list", "C:\\x\\a.txt", original);

  assert.equal(error.message, '[Action Runner] listPaths: can\'t list "C:\\x\\a.txt": ENOTDIR: something');
  assert.equal(error.code, "ENOTDIR");
  assert.equal(error.cause, original);
  assert.equal(error.retryable, false);
});

test("toPathStepError keeps a temporary fs error (EBUSY, EACCES) retryable", () => {
  for (const code of ["EBUSY", "EACCES", "EPERM", "ENOENT"]) {
    const error = toPathStepError("deletePath", "delete", "/tmp/x", fsError(code));
    assert.equal(error.code, code);
    assert.notEqual(error.retryable, false, code);
    assert.match(error.message, /deletePath: can't delete "\/tmp\/x"/);
  }
});

test("toPathStepError marks fs.cp shape errors not retryable", () => {
  const error = toPathStepError("copyPath", "copy", "/a", fsError("ERR_FS_CP_DIR_TO_NON_DIR"));
  assert.equal(error.retryable, false);
});

test("toPathStepError returns non-object, code-less, or already-marked errors unchanged", () => {
  const plain = new Error("no code");
  const numericCode = Object.assign(new Error("numeric"), { code: 5 });
  const marked = Object.assign(fsError("EBUSY"), { retryable: false });

  assert.equal(toPathStepError("a", "b", "c", plain), plain);
  assert.equal(toPathStepError("a", "b", "c", numericCode), numericCode);
  assert.equal(toPathStepError("a", "b", "c", marked), marked);
  assert.equal(toPathStepError("a", "b", "c", "boom"), "boom");
  assert.equal(toPathStepError("a", "b", "c", null), null);
  assert.equal(toPathStepError("a", "b", "c", undefined), undefined);
});

test("resolveStepPath returns an absolute path for a non-empty string", () => {
  assert.equal(resolveStepPath("some/rel", "createDir", "path"), path.resolve("some/rel"));
  assert.equal(path.isAbsolute(resolveStepPath(".", "createDir", "path")), true);
});

test("resolveStepPath rejects empty, blank and non-string values without retry", () => {
  for (const value of ["", "   ", undefined, null, 42, ["a"], {}]) {
    assert.throws(
      () => resolveStepPath(value, "copyPath", "to"),
      (error) =>
        error.message === '[Action Runner] copyPath: "to" must be a non-empty path' && error.retryable === false,
      String(value)
    );
  }
});

test("resolveStepPath hints at .path when given a listPaths entry object", () => {
  assert.throws(
    () => resolveStepPath({ path: "C:\\a", name: "a" }, "deletePath", "path"),
    (error) =>
      error.message.endsWith('(got an object: use its ".path", e.g. {{context.entry.path}})') &&
      error.retryable === false
  );
  assert.throws(
    () => resolveStepPath({ path: 5 }, "deletePath", "path"),
    (error) => !error.message.includes("got an object")
  );
});
