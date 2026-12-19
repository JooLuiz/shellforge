"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");

function validate(extra) {
  return normalizeSteps({ steps: [{ action: "apiRequest", url: "https://x.test/api", ...extra }] }, "api-test");
}

test("valid form configs pass", () => {
  assert.doesNotThrow(() => validate({ method: "POST", form: { grant_type: "refresh_token", client_secret: "{{env.SECRET}}" } }));
  assert.doesNotThrow(() => validate({ method: "put", form: { count: 2, keep: true, scope: ["read", "write"] } }));
  assert.doesNotThrow(() => validate({ method: "POST", form: { q: "x" }, paginate: { tokenPath: "next", tokenParam: "page" } }));
});

test("an empty form counts as not set", () => {
  assert.doesNotThrow(() => validate({ form: {} }));
  assert.doesNotThrow(() => validate({ method: "POST", form: {}, body: { a: 1 } }));
});

test("form must be an object of scalar values or lists of them", () => {
  assert.throws(() => validate({ method: "POST", form: "a=1" }), /"form" must be an object/);
  assert.throws(() => validate({ method: "POST", form: ["a"] }), /"form" must be an object/);
  assert.throws(() => validate({ method: "POST", form: null }), /"form" must be an object/);
  assert.throws(() => validate({ method: "POST", form: { nested: { a: 1 } } }), /"form\.nested" must be a string, number, boolean or a list of them/);
  assert.throws(() => validate({ method: "POST", form: { empty: null } }), /"form\.empty" must be/);
  assert.throws(() => validate({ method: "POST", form: { list: [1, { a: 1 }] } }), /"form\.list" must be/);
});

test("form can't be combined with body", () => {
  assert.throws(() => validate({ method: "POST", form: { a: "1" }, body: { b: 2 } }), /"form" and "body" can't be used together/);
  assert.throws(() => validate({ method: "POST", form: { a: "1" }, body: "raw" }), /"form" and "body" can't be used together/);
});

test("form requires a method that sends a body", () => {
  assert.throws(() => validate({ form: { a: "1" } }), /"form" requires a method that sends a body \(not GET, HEAD, OPTIONS\)/);
  assert.throws(() => validate({ method: "head", form: { a: "1" } }), /"form" requires a method that sends a body/);
});

test("form can't send the paginate token in the body", () => {
  assert.throws(
    () => validate({ method: "POST", form: { q: "x" }, paginate: { tokenPath: "next", tokenParam: "page", tokenIn: "body" } }),
    /"paginate\.tokenIn": "body" can't be used with "form"; send the token in the query/
  );
});

test("valid save configs pass", () => {
  assert.doesNotThrow(() => validate({ saveTo: "C:/downloads/report.pdf" }));
  assert.doesNotThrow(() => validate({ saveTo: "{{context.dir}}/{{context.name}}", storeAs: "download", ignoreHttpErrors: true }));
  assert.doesNotThrow(() => validate({ saveToDir: "C:/downloads", fileName: "report.pdf" }));
  assert.doesNotThrow(() => validate({ saveToDir: "{{context.dir}}", fileName: "{{context.att.filename}}", retry: { times: 2 } }));
  assert.doesNotThrow(() => validate({ method: "POST", saveTo: "out.bin", body: { id: 1 } }));
  assert.doesNotThrow(() => validate({ saveTo: "out.bin", secret: false, secretPaths: [] }));
});

test("save fields must be non-empty strings", () => {
  assert.throws(() => validate({ saveTo: "" }), /"saveTo" must be a non-empty string/);
  assert.throws(() => validate({ saveTo: 5 }), /"saveTo" must be a non-empty string/);
  assert.throws(() => validate({ saveToDir: "   ", fileName: "a.txt" }), /"saveToDir" must be a non-empty string/);
  assert.throws(() => validate({ saveToDir: "C:/d", fileName: "" }), /"fileName" must be a non-empty string/);
});

test("save options must be combined correctly", () => {
  assert.throws(() => validate({ saveTo: "a.txt", saveToDir: "C:/d", fileName: "a.txt" }), /"saveTo" and "saveToDir" can't be used together/);
  assert.throws(() => validate({ saveTo: "a.txt", fileName: "a.txt" }), /"fileName" only applies to "saveToDir"/);
  assert.throws(() => validate({ saveToDir: "C:/d" }), /"saveToDir" requires "fileName"/);
  assert.throws(() => validate({ fileName: "a.txt" }), /"fileName" requires "saveToDir"/);
});

test("save options conflict with paginate and HEAD", () => {
  assert.throws(() => validate({ saveTo: "a.json", paginate: { type: "link" } }), /"paginate" can't be used with "saveTo" or "saveToDir"/);
  assert.throws(() => validate({ method: "HEAD", saveTo: "a.json" }), /can't be used with method HEAD/);
});

test("secret and secretPaths are allowed with save options (they mask the error body)", () => {
  assert.doesNotThrow(() => validate({ saveTo: "a.json", secret: true, ignoreHttpErrors: true }));
  assert.doesNotThrow(() => validate({ saveToDir: "C:/d", fileName: "a.json", secret: true, secretPaths: ["token"] }));
});

test("form can be one context or env placeholder", () => {
  assert.doesNotThrow(() => validate({ method: "POST", form: "{{context.oauthForm}}" }));
  assert.doesNotThrow(() => validate({ method: "POST", form: " {{ env.FORM_FIELDS }} " }));
  assert.throws(() => validate({ method: "POST", form: "grant_type={{env.X}}" }), /or one \{\{context\.\*\}\}\/\{\{env\.\*\}\} placeholder/);
  assert.throws(() => validate({ form: "{{context.oauthForm}}" }), /"form" requires a method that sends a body/);
  assert.throws(() => validate({ method: "POST", form: "{{context.oauthForm}}", body: { a: 1 } }), /"form" and "body" can't be used together/);
  assert.throws(
    () => validate({ method: "POST", form: "{{context.f}}", paginate: { tokenPath: "next", tokenParam: "page", tokenIn: "body" } }),
    /"paginate\.tokenIn": "body" can't be used with "form"/
  );
});

test("form rejects a Content-Type header that isn't form-encoded", () => {
  assert.throws(
    () => validate({ method: "POST", form: { a: "1" }, headers: { "Content-Type": "application/json" } }),
    /"form" sends application\/x-www-form-urlencoded, but headers set Content-Type to "application\/json"/
  );
  assert.throws(() => validate({ method: "POST", form: "{{context.f}}", headers: { "content-type": "text/plain" } }), /but headers set Content-Type/);
  assert.doesNotThrow(() => validate({ method: "POST", form: { a: "1" }, headers: { "content-TYPE": "Application/X-WWW-Form-Urlencoded; charset=UTF-8" } }));
  assert.doesNotThrow(() => validate({ method: "POST", form: { a: "1" }, headers: { "Content-Type": "{{context.contentType}}" } }));
  assert.doesNotThrow(() => validate({ method: "POST", form: {}, body: { a: 1 }, headers: { "Content-Type": "application/json" } }));
});

test("a fileName without templates is checked when the config loads", () => {
  assert.throws(() => validate({ saveToDir: "C:/d", fileName: "../escape.txt" }), /must be a file name only, without folders/);
  assert.throws(() => validate({ saveToDir: "C:/d", fileName: "NUL.txt" }), /reserved Windows device name/);
  assert.throws(() => validate({ saveToDir: "C:/d", fileName: "x." }), /can't end with a dot or a space/);
  assert.throws(() => validate({ saveToDir: "C:/d", fileName: "CONIN$" }), /reserved Windows device name/);
  assert.throws(() => validate({ saveToDir: "C:/d", fileName: "COM¹.txt" }), /reserved Windows device name/);
});

test("basic auth still requires username and password", () => {
  assert.throws(() => validate({ auth: { type: "basic", username: "user" } }), /requires "auth\.username" and "auth\.password"/);
  assert.doesNotThrow(() => validate({ auth: { type: "basic", username: "user", password: "pass" } }));
});
