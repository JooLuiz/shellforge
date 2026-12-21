import { execFile } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { failedResponse, mockExecFileResponses } from "../../test/scheduledTaskFixtures";
import {
  cleanPowerShellErrorOutput,
  describePowerShellFailure,
  extractExecOutput,
  outputReportsAccessDenied,
  PowerShellRunError,
  runPowerShellCommandAsync,
  runPowerShellScriptAsync,
  toErrorMessage,
} from "./powerShellRunner";

vi.mock("node:child_process", () => ({
  execFile: vi.fn(),
}));

describe("powerShellRunner", () => {
  const execFileMock = vi.mocked(execFile);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("resolves stdout and stderr with default limits and no env override", async () => {
    mockExecFileResponses(execFileMock, { stdout: "out", stderr: "warn" });

    await expect(runPowerShellCommandAsync(["-Command", "x"])).resolves.toEqual({
      stdout: "out",
      stderr: "warn",
    });
    const options = execFileMock.mock.calls[0][2] as Record<string, unknown>;
    expect(options).toMatchObject({ encoding: "utf8", windowsHide: true, timeout: 15000 });
    expect(options).not.toHaveProperty("env");
  });

  it("merges extra env vars over process.env and applies custom limits", async () => {
    mockExecFileResponses(execFileMock, { stdout: "" });

    await runPowerShellCommandAsync(["-Command", "x"], {
      env: { SHELLFORGE_TASK_NAME: "A" },
      timeoutMs: 5,
      maxBuffer: 10,
    });

    const options = execFileMock.mock.calls[0][2] as { env: Record<string, string>; timeout: number; maxBuffer: number };
    expect(options.env.SHELLFORGE_TASK_NAME).toBe("A");
    expect(options.env.PATH ?? options.env.Path).toBeDefined();
    expect(options).toMatchObject({ timeout: 5, maxBuffer: 10 });
  });

  it("rejects with the output kept on the error", async () => {
    mockExecFileResponses(execFileMock, failedResponse("Command failed", "boom"));

    const error = await runPowerShellCommandAsync([]).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PowerShellRunError);
    expect(error).toMatchObject({ message: "Command failed", stderr: "boom", stdout: "" });
  });

  it("wraps inline scripts with stop-on-error and UTF-8 output", async () => {
    mockExecFileResponses(execFileMock, { stdout: "" });

    await runPowerShellScriptAsync(["Get-Thing"]);

    const args = execFileMock.mock.calls[0][1] as string[];
    expect(args.slice(0, 3)).toEqual(["-NoProfile", "-NonInteractive", "-Command"]);
    expect(args[3].split("\n")).toEqual([
      "$ErrorActionPreference = 'Stop'",
      "$ProgressPreference = 'SilentlyContinue'",
      "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false",
      "Get-Thing",
    ]);
  });

  it("formats errors and output", () => {
    expect(toErrorMessage(new Error("x"))).toBe("x");
    expect(toErrorMessage("x")).toBe("Unknown command execution error");
    expect(extractExecOutput({ stdout: Buffer.from("a"), stderr: "b" })).toEqual({ stdout: "a", stderr: "b" });
    expect(extractExecOutput({})).toEqual({ stdout: "", stderr: "" });
    expect(extractExecOutput(null)).toEqual({ stdout: "", stderr: "" });
    expect(describePowerShellFailure(new PowerShellRunError("long", "", "  short \r\n"))).toBe("short");
    expect(describePowerShellFailure(new Error("only message"))).toBe("only message");
  });

  it("keeps only the error text from CLIXML output", () => {
    const clixml =
      '#< CLIXML\r\n<Objs Version="1.1.0.1" xmlns="http://schemas.microsoft.com/powershell/2004/04">' +
      '<Obj S="progress" RefId="0"><TN RefId="0"><T>System.Management.Automation.PSCustomObject</T></TN></Obj>' +
      '<S S="Error">Get-ScheduledTask : Access &lt;denied&gt; &amp; &quot;more&quot;_x000D__x000A_</S>' +
      "<S S=\"Error\">At line:1 char:1 &apos;x&apos;_x000D__x000A_</S></Objs>";

    expect(cleanPowerShellErrorOutput(clixml)).toBe(
      "Get-ScheduledTask : Access <denied> & \"more\"\r\nAt line:1 char:1 'x'",
    );
    expect(cleanPowerShellErrorOutput("  plain error \r\n")).toBe("plain error");
  });

  it("falls back to the error message when CLIXML has no error records", () => {
    const progressOnly = '#< CLIXML\r\n<Objs Version="1.1.0.1"><Obj S="progress" RefId="0" /></Objs>';

    expect(cleanPowerShellErrorOutput(progressOnly)).toBe("");
    expect(describePowerShellFailure(new PowerShellRunError("Command failed", "", progressOnly))).toBe(
      "Command failed",
    );
  });

  it.each([
    ["Access is denied.", true],
    ["Acesso negado.", true],
    ["(HRESULT 0x80070005)", true],
    ["E_ACCESSDENIED", true],
    ["The task was removed.", false],
  ])("detects access denied in %j", (text, expected) => {
    expect(outputReportsAccessDenied("", text)).toBe(expected);
  });
});
