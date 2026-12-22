import { execFile } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  failedResponse,
  mockExecFileResponses,
  otherTask,
  registryResponse,
  shellForgeTask,
} from "../../test/scheduledTaskFixtures";
import {
  findLeftoverTasks,
  readShellForgeTaskCommand,
  removeLeftoverTask,
} from "./scheduledTaskLeftovers";

vi.mock("node:child_process", () => ({
  execFile: vi.fn(),
}));

describe("scheduledTaskLeftovers", () => {
  const execFileMock = vi.mocked(execFile);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("readShellForgeTaskCommand", () => {
    it("reads the command from a task made by a setup script", () => {
      expect(readShellForgeTaskCommand(shellForgeTask("A", "lancar-horas -v"))).toBe("lancar-horas -v");
    });

    it.each([
      ["a full powershell path", "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"],
      ["a quoted path", '"C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"'],
      ["no extension", "PowerShell"],
    ])("accepts %s", (_label, execute) => {
      expect(readShellForgeTaskCommand(shellForgeTask("A", "x", { execute }))).toBe("x");
    });

    it.each([
      ["another folder", shellForgeTask("A", "x", { path: "\\Folder\\" })],
      ["another program", shellForgeTask("A", "x", { execute: "pwsh.exe" })],
      [
        "other arguments",
        shellForgeTask("A", "x", {
          arguments: "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command \"sc.exe delete x\"",
        }),
      ],
      ["no action", shellForgeTask("A", "x", { execute: "", arguments: "" })],
    ])("ignores a task in %s", (_label, task) => {
      expect(readShellForgeTaskCommand(task)).toBeNull();
    });
  });

  describe("findLeftoverTasks", () => {
    it("returns ShellForge tasks without a script, sorted by name", () => {
      const leftovers = findLeftoverTasks(
        [
          shellForgeTask("Zeta", "z", { state: "Disabled" }),
          shellForgeTask("Owned"),
          shellForgeTask("Alpha", "a"),
          otherTask("System Task"),
        ],
        ["OWNED"],
      );

      expect(leftovers).toEqual([
        { taskName: "Alpha", state: "Ready", command: "a" },
        { taskName: "Zeta", state: "Disabled", command: "z" },
      ]);
    });
  });

  describe("removeLeftoverTask", () => {
    it("unregisters the task by its exact stored name passed through the environment", async () => {
      mockExecFileResponses(
        execFileMock,
        registryResponse([shellForgeTask("LanÃ§ar Horas", "restart")]),
        { stdout: "" },
        registryResponse([]),
      );

      await removeLeftoverTask("lanÃ§ar horas", ["BaterPonto"]);

      const [, args, options] = execFileMock.mock.calls[1] as unknown as [
        string,
        string[],
        { env: Record<string, string> },
      ];
      // Exact match instead of -TaskName, which treats [ ] * ? as wildcards.
      expect(args[3]).toContain(
        "Get-ScheduledTask -TaskPath '\\' -ErrorAction SilentlyContinue | Where-Object { $_.TaskName -eq $env:SHELLFORGE_TASK_NAME }",
      );
      expect(args[3]).toContain("$found | Unregister-ScheduledTask -Confirm:$false");
      expect(args[3]).not.toContain("-TaskName");
      expect(args[3]).not.toContain("LanÃ§ar");
      expect(options.env.SHELLFORGE_TASK_NAME).toBe("LanÃ§ar Horas");
    });

    it.each([
      ["an empty name", "", [shellForgeTask("A")]],
      ["a missing task", "Missing", [shellForgeTask("A")]],
      ["a task not made by ShellForge", "System", [otherTask("System", { path: "\\" })]],
      ["a task in another folder", "A", [shellForgeTask("A", "x", { path: "\\Folder\\" })]],
    ])("refuses %s", async (_label, taskName, tasks) => {
      mockExecFileResponses(execFileMock, registryResponse(tasks));

      await expect(removeLeftoverTask(taskName, [])).rejects.toThrow(
        "no longer exists or was not created by a ShellForge setup script",
      );
      expect(execFileMock.mock.calls.length).toBeLessThanOrEqual(1);
    });

    it("refuses a task that a script now refers to", async () => {
      mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("A")]));

      await expect(removeLeftoverTask("A", ["a"])).rejects.toThrow("now has a ShellForge script");
      expect(execFileMock).toHaveBeenCalledTimes(1);
    });

    it("fails when Task Scheduler can't be read", async () => {
      mockExecFileResponses(execFileMock, failedResponse("timeout"));

      await expect(removeLeftoverTask("A", [])).rejects.toThrow("Could not read Windows Task Scheduler.");
    });

    it("maps access denied to the administrator error", async () => {
      mockExecFileResponses(
        execFileMock,
        registryResponse([shellForgeTask("A")]),
        failedResponse("Command failed", "Unregister-ScheduledTask : Access is denied.\r\n(HRESULT 0x80070005)"),
      );

      await expect(removeLeftoverTask("A", [])).rejects.toThrow(
        "Administrator privileges are required to remove Windows scheduled tasks.",
      );
    });

    it("reports other unregister failures with PowerShell's error output", async () => {
      mockExecFileResponses(
        execFileMock,
        registryResponse([shellForgeTask("A")]),
        failedResponse("Command failed", "The system cannot find the file specified."),
      );

      await expect(removeLeftoverTask("A", [])).rejects.toThrow(
        'Failed to remove scheduled task "A". The system cannot find the file specified.',
      );
    });

    it("reports a task that disappeared before it could be removed", async () => {
      mockExecFileResponses(
        execFileMock,
        registryResponse([shellForgeTask("A[1]")]),
        { stdout: "SHELLFORGE_TASK_NOT_FOUND\r\n" },
      );

      await expect(removeLeftoverTask("A[1]", [])).rejects.toThrow(
        "no longer exists or was not created by a ShellForge setup script",
      );
      expect(execFileMock).toHaveBeenCalledTimes(2);
    });

    it("accepts the removal when the check afterwards can't read Task Scheduler", async () => {
      mockExecFileResponses(
        execFileMock,
        registryResponse([shellForgeTask("A")]),
        { stdout: "" },
        failedResponse("timeout"),
      );

      await expect(removeLeftoverTask("A", [])).resolves.toBeUndefined();
    });

    it("fails when the task is still registered afterwards", async () => {
      mockExecFileResponses(
        execFileMock,
        registryResponse([shellForgeTask("A")]),
        { stdout: "" },
        registryResponse([shellForgeTask("A")]),
      );

      await expect(removeLeftoverTask("A", [])).rejects.toThrow("still registered");
    });
  });
});
