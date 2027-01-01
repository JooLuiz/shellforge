"use strict";

// Pure tests of the shell invocation per platform; they run on every OS.

const test = require("node:test");
const assert = require("node:assert/strict");
const { defaultShellFor, isPowerShellShell, buildExecOptions } = require("../handlers/shellInvocation");
const { DEFAULT_MAX_BUFFER } = require("../handlers/shellFailure");

const encode = (command) => Buffer.from(command, "utf16le").toString("base64");

test("defaultShellFor gives powershell.exe on Windows and /bin/bash elsewhere", () => {
  assert.equal(defaultShellFor("win32"), "powershell.exe");
  assert.equal(defaultShellFor("linux"), "/bin/bash");
  assert.equal(defaultShellFor("darwin"), "/bin/bash");
});

test("buildExecOptions uses the platform default shell without shellArgs", () => {
  assert.equal(buildExecOptions({ command: "x" }, "x", "linux").options.shell, "/bin/bash");
  assert.equal(buildExecOptions({ command: "x" }, "x", "win32").options.shell, "powershell.exe");
});

test("buildExecOptions keeps an explicit shell as written", () => {
  const { command, options } = buildExecOptions({ command: "x", shell: "/bin/zsh" }, "x", "linux");
  assert.equal(command, "x");
  assert.equal(options.shell, "/bin/zsh");
});

test("buildExecOptions sets the default limits and adds env only when the step has one", () => {
  const plain = buildExecOptions({ command: "x" }, "x", "linux").options;
  assert.deepStrictEqual(plain, {
    cwd: undefined,
    timeout: 0,
    maxBuffer: DEFAULT_MAX_BUFFER,
    windowsHide: true,
    shell: "/bin/bash",
  });

  const withEnv = buildExecOptions({ command: "x", env: { SF_X: "1" } }, "x", "linux").options;
  assert.equal(withEnv.env.SF_X, "1");
});

test("buildExecOptions keeps the legacy -EncodedCommand string on Windows, byte for byte", () => {
  const command = 'Write-Output "héllo"';
  const result = buildExecOptions({ command, shellArgs: ["-NoProfile"] }, command, "win32");
  assert.equal(result.command, `powershell.exe -NoProfile -EncodedCommand ${encode(command)}`);
  assert.equal(result.options.shell, true);
  assert.equal("args" in result.options, false);
});

test("buildExecOptions keeps -EncodedCommand on Windows for a non-PowerShell shell too", () => {
  const result = buildExecOptions({ command: "x", shell: "cmd.exe", shellArgs: ["/d"] }, "x", "win32");
  assert.equal(result.command, `cmd.exe /d -EncodedCommand ${encode("x")}`);
  assert.equal(result.options.shell, true);
});

test("buildExecOptions uses -EncodedCommand for PowerShell shells off Windows", () => {
  for (const shell of ["pwsh", "/usr/bin/pwsh", "PowerShell.EXE"]) {
    const result = buildExecOptions({ command: "x", shell, shellArgs: ["-NoProfile"] }, "x", "linux");
    assert.equal(result.command, `${shell} -NoProfile -EncodedCommand ${encode("x")}`, shell);
    assert.equal(result.options.shell, true, shell);
  }
});

test("buildExecOptions gives the -c argv form for other shells off Windows", () => {
  const command = `echo "a  b" 'c'`;
  const result = buildExecOptions({ command, shell: "/bin/zsh", shellArgs: ["-l"] }, command, "linux");
  assert.equal(result.command, "/bin/zsh");
  assert.deepStrictEqual(result.options.args, ["-l", "-c", command]);
  assert.equal("shell" in result.options, false);
});

test("buildExecOptions gives the -c argv form for the default shell with shellArgs", () => {
  const result = buildExecOptions({ command: "x", shellArgs: ["-e"] }, "x", "linux");
  assert.equal(result.command, "/bin/bash");
  assert.deepStrictEqual(result.options.args, ["-e", "-c", "x"]);
});

test("isPowerShellShell matches powershell / pwsh by basename, with or without .exe", () => {
  assert.equal(isPowerShellShell("pwsh.exe"), true);
  assert.equal(isPowerShellShell("C:\\x\\powershell.exe"), true);
  assert.equal(isPowerShellShell("/opt/microsoft/powershell/7/pwsh"), true);
  assert.equal(isPowerShellShell("bash"), false);
  assert.equal(isPowerShellShell("powershell-preview"), false);
  assert.equal(isPowerShellShell("/bin/zsh"), false);
});
