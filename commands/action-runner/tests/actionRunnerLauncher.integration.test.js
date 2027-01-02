"use strict";

// The real Linux launchers (action-runner.sh and utils/shellforge-node.sh) run through bash / sh.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { POSIX_ONLY } = require("./platformSkip");

const LAUNCHER_TEST = POSIX_ONLY("bash launcher; runs on Linux");
const LAUNCHER_PATH = path.resolve(__dirname, "..", "action-runner.sh");
const NODE_WRAPPER_PATH = path.resolve(__dirname, "..", "..", "..", "utils", "shellforge-node.sh");
const MISSING_ACTION = "[ERROR] - [Action Runner] - Missing the mandatory parameter --action or -a.";

const HELLO_CONFIG = {
  actionRunner: {
    hello: {
      steps: [
        { action: "getArguments", defaults: { x: "none" }, optional: ["x"] },
        { action: "log", message: "hi {{context.x}}" },
      ],
    },
  },
};

function createTempDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function createUserData(t) {
  const userData = createTempDir(t, "shellforge-launcher-");
  fs.mkdirSync(path.join(userData, "config"), { recursive: true });
  fs.writeFileSync(path.join(userData, "config", "config.json"), JSON.stringify(HELLO_CONFIG), "utf8");
  return userData;
}

function runLauncher(t, args) {
  const result = spawnSync("bash", [LAUNCHER_PATH, ...args], {
    env: { ...process.env, SHELLFORGE_USER_DATA: createUserData(t) },
    encoding: "utf8",
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

test("action-runner.sh reports a missing action", { skip: LAUNCHER_TEST }, (t) => {
  const { status, output } = runLauncher(t, ["--verbose"]);
  assert.equal(status, 1);
  assert.match(output, new RegExp(MISSING_ACTION.replace(/[[\]().-]/g, "\\$&")));
});

test("action-runner.sh reports -a and --action without a value", { skip: LAUNCHER_TEST }, (t) => {
  for (const option of ["-a", "--action"]) {
    const { status, output } = runLauncher(t, [option]);
    assert.equal(status, 1, option);
    assert.ok(output.includes(`The parameter ${option} requires an action name.`), output);
  }
});

test("action-runner.sh runs the action for -A, --action <name> and --action=<name>", { skip: LAUNCHER_TEST }, (t) => {
  for (const args of [["-A", "hello"], ["--action", "hello"], ["--action=hello"], ["action=hello"]]) {
    const { status, output } = runLauncher(t, args);
    assert.equal(status, 0, `${args.join(" ")}: ${output}`);
    assert.match(output, /hi none/, args.join(" "));
  }
});

test("action-runner.sh passes an argument with spaces through whole", { skip: LAUNCHER_TEST }, (t) => {
  const { status, output } = runLauncher(t, ["-a", "hello", "--arg.x=a b"]);
  assert.equal(status, 0, output);
  assert.match(output, /hi a b/);
});

test("shellforge-node.sh prefers the bundled ../nodejs/bin/node", { skip: LAUNCHER_TEST }, (t) => {
  const root = createTempDir(t, "shellforge-node-wrapper-");
  const wrapperCopy = path.join(root, "utils", "shellforge-node.sh");
  const fakeNode = path.join(root, "nodejs", "bin", "node");
  fs.mkdirSync(path.dirname(wrapperCopy), { recursive: true });
  fs.mkdirSync(path.dirname(fakeNode), { recursive: true });
  fs.copyFileSync(NODE_WRAPPER_PATH, wrapperCopy);
  fs.writeFileSync(fakeNode, '#!/bin/sh\necho FAKE_NODE "$@"\n', { mode: 0o755 });

  const result = spawnSync("sh", [wrapperCopy, "x"], { encoding: "utf8" });
  assert.equal(result.stdout.trim(), "FAKE_NODE x");
});

test("shellforge-node.sh falls back to node from PATH", { skip: LAUNCHER_TEST }, (t) => {
  const root = createTempDir(t, "shellforge-node-path-");
  const wrapperCopy = path.join(root, "utils", "shellforge-node.sh");
  fs.mkdirSync(path.dirname(wrapperCopy), { recursive: true });
  fs.copyFileSync(NODE_WRAPPER_PATH, wrapperCopy);

  const result = spawnSync("sh", [wrapperCopy, "-e", "console.log('real')"], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH}` },
  });
  assert.equal(result.stdout.trim(), "real");
});
