import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  failedResponse,
  mockExecFileResponses,
  registryResponse,
  shellForgeTask,
} from "../../test/scheduledTaskFixtures";
import { getRepoPaths } from "./repoPaths";
import { assertTaskRemoved, runScheduledTaskScript } from "./scheduledTaskScriptRunner";

vi.mock("node:child_process", () => ({
  execFile: vi.fn(),
  execFileSync: vi.fn(),
}));

vi.mock("node:fs", () => ({
  default: { existsSync: vi.fn() },
}));

vi.mock("./repoPaths", () => ({
  getRepoPaths: vi.fn(),
}));

describe("runScheduledTaskScript", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getRepoPaths).mockReturnValue({
      userDataRoot: "C:\\repo",
      runtimeRoot: "C:\\runtime",
      configPath: "C:\\repo\\config\\config.json",
      scheduledTasksDir: "C:\\repo\\scheduled-tasks",
    });
    vi.mocked(fs.existsSync).mockReturnValue(true);
  });

  it("fails when the script file is missing", () => {
    vi.mocked(fs.existsSync).mockReturnValue(false);

    expect(() => runScheduledTaskScript("setup-x-task.ps1", true)).toThrow(
      "Scheduled task script not found: C:\\repo\\scheduled-tasks\\setup-x-task.ps1",
    );
    expect(vi.mocked(execFileSync)).not.toHaveBeenCalled();
  });

  it("reports a registration failure printed by the script", () => {
    vi.mocked(execFileSync).mockReturnValue("[ERROR] - Failed to create the scheduled task.\r\n");

    expect(() => runScheduledTaskScript("setup-x-task.ps1", true)).toThrow(
      'Failed to enable scheduled task from "setup-x-task.ps1". The Windows scheduled task could not be created.',
    );
  });

  it("returns the output of a -Remove run", () => {
    vi.mocked(execFileSync).mockReturnValue("[INFO] - Scheduled task 'X' does not exist, nothing to remove.\r\n");

    expect(runScheduledTaskScript("setup-x-task.ps1", false)).toEqual({
      stdout: "[INFO] - Scheduled task 'X' does not exist, nothing to remove.\r\n",
      stderr: "",
    });
  });
});

describe("assertTaskRemoved", () => {
  const removedOutput = { stdout: "[SUCCESS] - Scheduled task 'X' has been removed.\r\n", stderr: "" };
  const deniedOutput = { stdout: removedOutput.stdout, stderr: "Unregister-ScheduledTask : Access is denied." };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ["the task is gone", registryResponse([]), removedOutput],
    ["Task Scheduler can't be read and the script reported no error", failedResponse("timeout"), removedOutput],
  ])("resolves when %s", async (_label, response, output) => {
    mockExecFileResponses(vi.mocked(execFile), response);

    await expect(assertTaskRemoved("X", output, "admin")).resolves.toBeUndefined();
  });

  it.each([
    ["the task is still there", registryResponse([shellForgeTask("X")]), removedOutput, "still registered"],
    ["the task is still there after access denied", registryResponse([shellForgeTask("X")]), deniedOutput, "admin"],
    ["Task Scheduler can't be read after access denied", failedResponse("timeout"), deniedOutput, "admin"],
  ])("fails when %s", async (_label, response, output, message) => {
    mockExecFileResponses(vi.mocked(execFile), response);

    await expect(assertTaskRemoved("X", output, "admin")).rejects.toThrow(message);
  });
});
