"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { runSteps } = require("../runSteps");
const { handleForEach } = require("../handlers/forEachHandler");
const { describeItem } = require("../handlers/forEachFailures");
const { registerSecret, clearSecrets } = require("../secretRegistry");

const resources = { runSteps };
const noopLogInfo = () => {};

// Fails the iteration whose item equals `failingItem`; every iteration records its item in context.seen.
function failWhenItemIs(failingItem, message = "bad {{context.item}}") {
  return [
    {
      action: "transform",
      expression: "[...(context.seen ?? []), context.item]",
      storeAs: "seen",
    },
    {
      action: "ifElse",
      left: "{{context.item}}",
      operator: "eq",
      right: failingItem,
      then: [{ action: "fail", message }],
    },
  ];
}

test("continueOnError runs every iteration, stores failures and fails with a summary", async () => {
  const runtimeContext = {};
  const step = {
    action: "forEach",
    list: ["a", "b", "c"],
    continueOnError: true,
    storeFailuresAs: "failures",
    steps: failWhenItemIs("b"),
  };

  await assert.rejects(
    () => runSteps(resources, [step], noopLogInfo, runtimeContext),
    (error) => {
      assert.equal(
        error.message,
        "[Action Runner] forEach: 1 of 3 iteration(s) failed:\n- iteration 2 (b): [Action Runner] fail: bad b"
      );
      return true;
    }
  );

  assert.deepEqual(runtimeContext.seen, ["a", "b", "c"]);
  assert.deepEqual(runtimeContext.failures, [
    { index: 1, item: "b", error: "[Action Runner] fail: bad b" },
  ]);
  assert.equal("item" in runtimeContext, false);
  assert.equal("index" in runtimeContext, false);
});

test("continueOnError with no failures stores [] and does not throw", async () => {
  const runtimeContext = {};
  const step = {
    action: "forEach",
    list: ["a", "c"],
    continueOnError: true,
    storeFailuresAs: "failures",
    steps: failWhenItemIs("b"),
  };

  await runSteps(resources, [step], noopLogInfo, runtimeContext);

  assert.deepEqual(runtimeContext.failures, []);
  assert.deepEqual(runtimeContext.seen, ["a", "c"]);
});

test("storeFailuresAs is set to [] even when the loop fails before it starts", async () => {
  const runtimeContext = { notList: "abc", failures: "stale" };
  const step = {
    action: "forEach",
    list: "{{context.notList}}",
    continueOnError: true,
    storeFailuresAs: "failures",
    steps: [{ action: "wait", ms: 1 }],
  };

  await assert.rejects(
    () => runSteps(resources, [step], noopLogInfo, runtimeContext),
    /forEach "list" must resolve to an array/
  );
  assert.deepEqual(runtimeContext.failures, []);
});

test("a nested loop reusing the outer storeFailuresAs name does not hide the outer list", async () => {
  const runtimeContext = {};
  const step = {
    action: "forEach",
    list: ["o1", "o2"],
    as: "outer",
    continueOnError: true,
    storeFailuresAs: "failures",
    steps: [
      { action: "forEach", list: ["i1"], continueOnError: true, storeFailuresAs: "failures", steps: [{ action: "wait", ms: 0 }] },
      { action: "ifElse", left: "{{context.outer}}", operator: "eq", right: "o2", then: [{ action: "fail" }] },
    ],
  };

  await assert.rejects(() => runSteps(resources, [step], noopLogInfo, runtimeContext));
  assert.equal(runtimeContext.failures.length, 1);
  assert.equal(runtimeContext.failures[0].item, "o2");
});

test("without continueOnError the loop stops at the first failure", async () => {
  const runtimeContext = {};
  const step = { action: "forEach", list: ["a", "b", "c"], steps: failWhenItemIs("b") };

  await assert.rejects(
    () => runSteps(resources, [step], noopLogInfo, runtimeContext),
    /^Error: \[Action Runner\] fail: bad b$/
  );
  assert.deepEqual(runtimeContext.seen, ["a", "b"]);
});

test("continueOnError in count mode records the index without an item", async () => {
  const runtimeContext = {};
  const step = {
    action: "forEach",
    count: 2,
    continueOnError: true,
    storeFailuresAs: "failures",
    steps: [{ action: "fail", message: "boom {{context.index}}" }],
  };

  await assert.rejects(
    () => runSteps(resources, [step], noopLogInfo, runtimeContext),
    (error) => {
      assert.match(error.message, /2 of 2 iteration\(s\) failed:/);
      assert.match(error.message, /\n- iteration 1: \[Action Runner\] fail: boom 0\n- iteration 2: /);
      return true;
    }
  );
  assert.deepEqual(runtimeContext.failures, [
    { index: 0, error: "[Action Runner] fail: boom 0" },
    { index: 1, error: "[Action Runner] fail: boom 1" },
  ]);
});

test("continueOnError restores named loop variables and keeps outer values", async () => {
  const runtimeContext = { ticket: "outer", ticketIndex: 99 };
  const step = {
    action: "forEach",
    list: ["x"],
    as: "ticket",
    continueOnError: true,
    steps: [{ action: "fail" }],
  };

  await assert.rejects(() => runSteps(resources, [step], noopLogInfo, runtimeContext));
  assert.equal(runtimeContext.ticket, "outer");
  assert.equal(runtimeContext.ticketIndex, 99);
});

test("a failing inner continueOnError loop counts as one failure of the outer loop", async () => {
  const runtimeContext = {};
  const step = {
    action: "forEach",
    list: ["o1", "o2"],
    as: "outer",
    continueOnError: true,
    storeFailuresAs: "outerFailures",
    steps: [
      {
        action: "forEach",
        list: ["i1", "i2"],
        continueOnError: true,
        steps: [
          {
            action: "ifElse",
            left: "{{context.outer}}",
            operator: "eq",
            right: "o2",
            then: [{ action: "fail", message: "{{context.item}}" }],
          },
        ],
      },
    ],
  };

  await assert.rejects(
    () => runSteps(resources, [step], noopLogInfo, runtimeContext),
    /^Error: \[Action Runner\] forEach: 1 of 2 iteration\(s\) failed:\n- iteration 2 \(o2\): \[Action Runner\] forEach: 2 of 2/
  );
  assert.equal(runtimeContext.outerFailures.length, 1);
  assert.equal(runtimeContext.outerFailures[0].item, "o2");
});

test("continueOnError failures can be handled by a wrapping tryCatch", async () => {
  const runtimeContext = {};
  const steps = [
    {
      action: "tryCatch",
      try: [
        {
          action: "forEach",
          list: ["a", "b"],
          continueOnError: true,
          storeFailuresAs: "failures",
          steps: failWhenItemIs("b"),
        },
      ],
      catch: [{ action: "transform", expression: "context.failures.length", storeAs: "failureCount" }],
    },
  ];

  await runSteps(resources, steps, noopLogInfo, runtimeContext);
  assert.equal(runtimeContext.failureCount, 1);
});

test("secrets are masked in stored failures and in the summary", async (t) => {
  registerSecret("super-secret-token");
  t.after(() => clearSecrets());

  const runtimeContext = {};
  const step = {
    action: "forEach",
    count: 1,
    continueOnError: true,
    storeFailuresAs: "failures",
    steps: [{ action: "fail", message: "token super-secret-token rejected" }],
  };

  await assert.rejects(
    () => runSteps(resources, [step], noopLogInfo, runtimeContext),
    (error) => {
      assert.equal(error.message.includes("super-secret-token"), false);
      return true;
    }
  );
  assert.equal(runtimeContext.failures[0].error.includes("super-secret-token"), false);
});

test("continueOnError records non-Error throws from sub-steps", async () => {
  const runtimeContext = {};
  const throwingResources = {
    runSteps: async () => {
      throw "plain string failure";
    },
  };
  const step = {
    action: "forEach",
    list: [{ key: "ABC-1" }],
    continueOnError: true,
    storeFailuresAs: "failures",
    steps: [{ action: "wait", ms: 1 }],
  };

  await assert.rejects(
    () => handleForEach(throwingResources, step, noopLogInfo, runtimeContext),
    /\n- iteration 1: plain string failure$/
  );
  assert.deepEqual(runtimeContext.failures, [
    { index: 0, item: { key: "ABC-1" }, error: "plain string failure" },
  ]);
});

test("describeItem labels primitives only and truncates long labels", () => {
  assert.equal(describeItem("ABC-1"), "ABC-1");
  assert.equal(describeItem(7), "7");
  assert.equal(describeItem(false), "false");
  assert.equal(describeItem({ key: "x" }), null);
  assert.equal(describeItem(["x"]), null);
  assert.equal(describeItem(null), null);
  assert.equal(describeItem("x".repeat(100)), `${"x".repeat(57)}...`);
});
