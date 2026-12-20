"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { runTransformExpression, DEFAULT_TIMEOUT_MS } = require("../transformSandbox");

// Tests about timeouts pass SHORT_TIMEOUT_MS. The rest use a generous budget, so a busy machine
// (core test files run in parallel) cannot turn a normal result into a timeout.
const SHORT_TIMEOUT_MS = 100;
const GENEROUS_TIMEOUT_MS = 10000;

function run(expression, context = {}, timeoutMs = GENEROUS_TIMEOUT_MS) {
  return runTransformExpression(expression, context, timeoutMs);
}

test("transform counts, maps and filters context data", () => {
  const context = { issues: [{ key: "A-1" }, { summary: "no key" }, { key: "A-2" }] };

  assert.equal(run("context.issues.length", context), 3);
  assert.deepEqual(run("context.issues.filter((i) => i.key).map((i) => i.key)", context), ["A-1", "A-2"]);
});

test("transform supports object literals, set difference, URL encoding and dates", () => {
  assert.deepEqual(run("{ a: 1, b: [2] }"), { a: 1, b: [2] });
  assert.deepEqual(
    run("context.open.filter((id) => !context.handled.includes(id))", { open: [1, 2, 3], handled: [2] }),
    [1, 3]
  );
  assert.equal(run("encodeURIComponent(context.jql)", { jql: "status = 'Done' & x" }), "status%20%3D%20'Done'%20%26%20x");
  assert.equal(run("new Date(Date.UTC(2026, 0, 2)).toISOString().slice(0, 10)"), "2026-01-02");
});

test("transform accepts a trailing line comment and a multi-statement IIFE", () => {
  assert.deepEqual(run("[1, 2] // keys"), [1, 2]);
  assert.equal(run("(() => {\n  const total = context.values.reduce((sum, v) => sum + v, 0);\n  return total * 2;\n})()", { values: [1, 2, 3] }), 12);
});

test("transform results are host-realm plain data", () => {
  const result = run("[{ a: [1] }]");

  assert.equal(Array.isArray(result), true);
  assert.equal(result instanceof Array, true);
  assert.equal(result[0].a instanceof Array, true);
  assert.equal(Object.getPrototypeOf(result[0]), Object.prototype);
});

test("transform results follow JSON rules", () => {
  assert.deepEqual(run("{ when: new Date(0), bad: NaN, gone: undefined }"), {
    when: "1970-01-01T00:00:00.000Z",
    bad: null,
  });
  assert.equal(run("null"), null);
});

test("transform blocks escapes to the host process", () => {
  const escapeAttempts = [
    "context.constructor.constructor('return process')()",
    "globalThis.constructor.constructor('return process')()",
    "Object.getPrototypeOf(globalThis).constructor.constructor('return process')()",
    "eval('1 + 1')",
    "Function('return 1')()",
    "__runTransform.constructor('return process')()",
  ];

  escapeAttempts.forEach((expression) => {
    assert.throws(() => run(expression, { a: 1 }), /EvalError: Code generation from strings disallowed/, expression);
  });

  assert.equal(run("typeof process + ',' + typeof require + ',' + typeof module"), "undefined,undefined,undefined");
});

test("transform cannot change the caller's data", () => {
  const context = { list: [1], nested: { value: "a" } };

  run("(context.list.push(2), context.nested.value = 'b', context.added = true, 1)", context);

  assert.deepEqual(context, { list: [1], nested: { value: "a" } });
});

test("transform starts every run in a fresh context", () => {
  run("(globalThis.leftover = 1, 1)");
  assert.equal(run("typeof leftover"), "undefined");
});

test("transform times out on endless loops and hostile toJSON or getters", () => {
  const hangingExpressions = [
    "(() => { while (true) {} })()",
    "({ toJSON() { while (true) {} } })",
    "(() => { throw { get message() { while (true) {} } }; })()",
  ];

  hangingExpressions.forEach((expression) => {
    assert.throws(() => run(expression, {}, SHORT_TIMEOUT_MS), /transform: expression timed out after 100 ms/, expression);
  });
});

// node:test enables async hooks, and Node aborts the process when a vm timeout fires inside a
// microtask while async hooks are on. The action-runner process does not enable them, so these
// cases run in a plain child process, as the runner would.
function runInPlainProcess(expression) {
  const sandboxPath = path.join(__dirname, "..", "transformSandbox.js");
  const script = `
    const { runTransformExpression } = require(${JSON.stringify(sandboxPath)});
    try { runTransformExpression(process.argv[1], {}, 500); console.log("no error"); }
    catch (error) { console.log(error.message); }
    setTimeout(() => console.log("still running"), 10);
  `;
  const child = spawnSync(process.execPath, ["-e", script, expression], { encoding: "utf8", timeout: 10000 });
  return child.stdout.trim().split(/\r?\n/);
}

test("transform times out on endless promise chains and keeps the process running", () => {
  const hangingExpressions = [
    "(Promise.resolve().then(function loop() { return Promise.resolve().then(loop); }), 1)",
    "(Promise.resolve().then(() => { while (true) {} }), 1)",
    "((async () => { await null; while (true) {} })(), 1)",
  ];

  hangingExpressions.forEach((expression) => {
    assert.deepEqual(
      runInPlainProcess(expression),
      ["[Action Runner] transform: expression timed out after 500 ms", "still running"],
      expression
    );
  });
});

test("transform rejects results that are not plain data", () => {
  assert.throws(() => run("undefined"), /returned undefined/);
  assert.throws(() => run("(() => { context.x; })()"), /returned undefined/);
  assert.throws(() => run("Promise.resolve(1)"), /async expressions are not supported/);
  assert.throws(() => run("() => 1"), /returned a function/);
  assert.throws(() => run("new Map([[1, 2]])"), /Map and Set results are not supported/);
  assert.throws(() => run("{ ids: new Set([1]) }"), /Map and Set results are not supported/);
  assert.throws(() => run("10n"), /BigInt/);
  assert.throws(() => run("Symbol('x')"), /not JSON-serializable/);
});

test("transform still checks the result after the expression replaces JSON, Map or Set", () => {
  assert.equal(run("(JSON = null, 5)"), 5);
  assert.throws(() => run("(() => { const m = new Map(); globalThis.Map = Array; return m; })()"), /Map and Set/);
});

test("transform reports errors thrown by the expression", () => {
  assert.throws(() => run("context.missing.field"), /\[Action Runner\] transform: TypeError: Cannot read properties of undefined/);
  assert.throws(() => run("(() => { throw new RangeError('too big'); })()"), /transform: RangeError: too big/);
  assert.throws(() => run("(() => { throw 'plain text'; })()"), /transform: Error: plain text/);
});

test("transform prefixes syntax errors when validation was skipped", () => {
  assert.throws(
    () => run("context.x)"),
    (error) => /^\[Action Runner\] transform: SyntaxError: /.test(error.message) && error.cause instanceof SyntaxError
  );
});

test("transform accepts one trailing semicolon but not two", () => {
  assert.equal(run("context.a.length;", { a: [1, 2] }), 2);
  assert.equal(run("context.a.length ;  \n", { a: [1, 2] }), 2);
  assert.throws(() => run("1;;"), /transform: SyntaxError/);
});

test("transform counts loading the context against the same timeout", () => {
  const largeContext = { rows: Array.from({ length: 200000 }, (_, index) => ({ index, label: `row-${index}` })) };

  assert.throws(() => runTransformExpression("1", largeContext, 1), /transform: context too large to load within 1 ms/);
});

test("transform falls back to the default timeout for missing or invalid values", () => {
  assert.equal(DEFAULT_TIMEOUT_MS, 1000);
  assert.equal(runTransformExpression("1 + 1", {}, undefined), 2);
  assert.equal(runTransformExpression("1 + 1", {}, -5), 2);
});

test("transform reports a context that is not JSON-serializable", () => {
  const circular = { name: "loop" };
  circular.self = circular;
  const expectError = (pattern) => (error) => pattern.test(error.message) && error.cause !== undefined;

  assert.throws(() => run("1", { big: 10n }), expectError(/^\[Action Runner\] transform: context is not JSON-serializable: .*BigInt/));
  assert.throws(() => run("1", circular), expectError(/^\[Action Runner\] transform: context is not JSON-serializable: .*circular/i));
  assert.throws(() => run("1", { toJSON: () => { throw "plain"; } }), /context is not JSON-serializable: plain$/);
  assert.throws(() => run("1", { toJSON: () => undefined }), /context is not JSON-serializable: it has no JSON form$/);
});

test("transform treats a missing context as an empty object", () => {
  assert.deepEqual(runTransformExpression("context", null, GENEROUS_TIMEOUT_MS), {});
  assert.deepEqual(runTransformExpression("context", undefined, GENEROUS_TIMEOUT_MS), {});
});
