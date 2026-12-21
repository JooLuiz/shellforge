import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildTaskRecord,
  failedResponse,
  mockExecFileResponses,
  otherTask,
  registryResponse,
  shellForgeTask,
} from "../../test/scheduledTaskFixtures";
import { listScheduledTaskRecords, parseScheduledTaskContent } from "./ps1Parser";
import { getRepoPaths } from "./repoPaths";
import {
  buildScheduledTaskCommandArgs,
  listScheduledTasks,
  toggleScheduledTask,
} from "./scheduledTasksService";

vi.mock("node:child_process", () => ({
  execFile: vi.fn(),
  execFileSync: vi.fn(),
}));

vi.mock("node:fs", () => ({
  default: {
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
    writeFileSync: vi.fn(),
    unlinkSync: vi.fn(),
  },
}));

vi.mock("./ps1Parser", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./ps1Parser")>()),
  listScheduledTaskRecords: vi.fn(),
  parseScheduledTaskContent: vi.fn(),
}));

vi.mock("./repoPaths", () => ({
  getRepoPaths: vi.fn(),
}));

vi.mock("./configService", () => ({
  readConfig: vi.fn(() => ({
    actionRunner: {},
    ui: { predefinedCommands: {}, customActions: {} },
  })),
}));

const SUCCESS_OUTPUT = "[SUCCESS] - Scheduled task 'BaterPonto' created successfully!\r\n";
const SCRIPT = "setup-bater-ponto-task.ps1";

describe("scheduledTasksService: list and toggle", () => {
  const execFileMock = vi.mocked(execFile);
  const execFileSyncMock = vi.mocked(execFileSync);
  const listScheduledTaskRecordsMock = vi.mocked(listScheduledTaskRecords);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getRepoPaths).mockReturnValue({
      userDataRoot: "C:\\repo",
      runtimeRoot: "C:\\runtime",
      configPath: "C:\\repo\\config\\config.json",
      scheduledTasksDir: "C:\\repo\\scheduled-tasks",
    });
    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.readFileSync).mockReturnValue('$TaskName = "BaterPonto"');
    execFileSyncMock.mockImplementation(() => SUCCESS_OUTPUT);
    vi.mocked(parseScheduledTaskContent).mockReturnValue(buildTaskRecord());
  });

  it("builds PowerShell args for both enable and disable flows", () => {
    const scriptPath = "C:\\repo\\scheduled-tasks\\setup-x.ps1";
    expect(buildScheduledTaskCommandArgs(scriptPath, true)).toEqual([
      "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath,
    ]);
    expect(buildScheduledTaskCommandArgs(scriptPath, false)).toEqual([
      "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath, "-Remove",
    ]);
  });

  describe("listScheduledTasks", () => {
    it("reports registered, disabled and not registered tasks", async () => {
      listScheduledTaskRecordsMock.mockReturnValue([
        buildTaskRecord(),
        buildTaskRecord({ fileName: "setup-outro-task.ps1", actionName: "Outro" }),
        buildTaskRecord({ fileName: "setup-parado-task.ps1", actionName: "Parado" }),
      ]);
      mockExecFileResponses(
        execFileMock,
        registryResponse([
          shellForgeTask("BaterPonto"),
          shellForgeTask("Parado", "parado", { state: "Disabled" }),
          otherTask("SomeOtherTask"),
        ]),
      );

      const overview = await listScheduledTasks();

      expect(overview.tasks.map((task) => [task.registrationStatus, task.isEnabled])).toEqual([
        ["registered", true],
        ["notRegistered", false],
        ["disabled", true],
      ]);
      expect(overview.leftoverTasks).toEqual([]);
      expect(overview.registryError).toBeUndefined();
    });

    it("matches names case-insensitively and only in the root folder", async () => {
      listScheduledTaskRecordsMock.mockReturnValue([
        buildTaskRecord(),
        buildTaskRecord({ fileName: "setup-outro-task.ps1", actionName: "Outro" }),
      ]);
      mockExecFileResponses(
        execFileMock,
        registryResponse([
          shellForgeTask("baterponto"),
          shellForgeTask("Outro", "outro", { path: "\\Other\\" }),
        ]),
      );

      const overview = await listScheduledTasks();

      expect(overview.tasks.map((task) => task.registrationStatus)).toEqual([
        "registered",
        "notRegistered",
      ]);
    });

    it("marks every status unknown and reports the error when Task Scheduler can't be read", async () => {
      listScheduledTaskRecordsMock.mockReturnValue([buildTaskRecord()]);
      mockExecFileResponses(execFileMock, failedResponse("Command failed", "Get-ScheduledTask : boom"));

      const overview = await listScheduledTasks();

      expect(overview.tasks[0]).toMatchObject({ registrationStatus: "unknown", isEnabled: false });
      expect(overview.leftoverTasks).toEqual([]);
      expect(overview.registryError).toBe(
        "Could not read Windows Task Scheduler. Get-ScheduledTask : boom",
      );
    });

    it("lists ShellForge-created tasks that no script refers to", async () => {
      listScheduledTaskRecordsMock.mockReturnValue([buildTaskRecord()]);
      mockExecFileResponses(
        execFileMock,
        registryResponse([
          shellForgeTask("BaterPonto"),
          shellForgeTask("LanÃ§ar Horas", "restart"),
          otherTask("LvfCleanup", { path: "\\", execute: "powershell.exe" }),
        ]),
      );

      const overview = await listScheduledTasks();

      expect(overview.leftoverTasks).toEqual([
        { taskName: "LanÃ§ar Horas", state: "Ready", command: "restart" },
      ]);
    });

    it("uses the task name of scripts that failed to parse", async () => {
      listScheduledTaskRecordsMock.mockReturnValue([
        buildTaskRecord({
          fileName: "setup-broken-task.ps1",
          actionName: "setup-broken-task.ps1",
          taskName: "Broken",
          parseError: "Missing \"$actionArguments\" line",
        }),
        buildTaskRecord({
          fileName: "setup-empty-task.ps1",
          actionName: "setup-empty-task.ps1",
          parseError: "Missing \"$TaskName\" assignment",
        }),
      ]);
      mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("Broken", "broken")]));

      const overview = await listScheduledTasks();

      expect(overview.tasks.map((task) => task.registrationStatus)).toEqual(["registered", "unknown"]);
      expect(overview.tasks[0].actionNameError).toBeUndefined();
      expect(overview.leftoverTasks).toEqual([]);
    });

    it("attaches actionNameError for invalid stored task names", async () => {
      listScheduledTaskRecordsMock.mockReturnValue([
        buildTaskRecord({ fileName: "setup-lancar-horas-task.ps1", actionName: "Lançar Horas" }),
      ]);
      mockExecFileResponses(execFileMock, registryResponse([]));

      const overview = await listScheduledTasks();

      expect(overview.tasks[0]?.actionNameError).toContain("ASCII letters");
    });
  });

  describe("toggleScheduledTask", () => {
    it("throws descriptive errors when the script fails", async () => {
      execFileSyncMock.mockImplementation(() => {
        throw new Error("Access denied");
      });

      await expect(toggleScheduledTask(SCRIPT, false)).rejects.toThrow(
        'Failed to disable scheduled task from "setup-bater-ponto-task.ps1". Access denied',
      );
    });

    it("throws an administrator error when the script reports missing elevation with exit code 0", async () => {
      execFileSyncMock.mockReturnValue(
        "[ERROR] - This script must be run as Administrator. Right-click PowerShell and select 'Run as administrator'.\r\n",
      );

      await expect(toggleScheduledTask(SCRIPT, true)).rejects.toThrow(
        "Administrator privileges are required to enable or disable Windows scheduled tasks.",
      );
    });

    it("throws an administrator error when the script exits non-zero for missing elevation", async () => {
      execFileSyncMock.mockImplementation(() => {
        throw Object.assign(new Error("Command failed"), {
          stdout: "[ERROR] - This script must be run as Administrator.\r\n",
          stderr: "",
        });
      });

      await expect(toggleScheduledTask(SCRIPT, true)).rejects.toThrow(
        "Administrator privileges are required to enable or disable Windows scheduled tasks.",
      );
    });

    it("throws when enabling without a success marker in script output", async () => {
      execFileSyncMock.mockReturnValue("[INFO] - nothing happened\r\n");

      await expect(toggleScheduledTask(SCRIPT, true)).rejects.toThrow(
        "The Windows scheduled task was not registered.",
      );
    });

    it("throws when Task Scheduler does not list the task after enabling", async () => {
      mockExecFileResponses(execFileMock, registryResponse([otherTask("SomeOtherTask")]));

      await expect(toggleScheduledTask(SCRIPT, true)).rejects.toThrow(
        "The Windows scheduled task was not registered.",
      );
    });

    it("trusts the script's success when the check after enabling can't run", async () => {
      mockExecFileResponses(execFileMock, failedResponse("timeout"));

      await expect(toggleScheduledTask(SCRIPT, true)).resolves.toBeUndefined();
    });

    it("verifies registration after enabling", async () => {
      mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("BaterPonto")]));

      await expect(toggleScheduledTask(SCRIPT, true)).resolves.toBeUndefined();
    });

    it("verifies the task is gone after disabling", async () => {
      execFileSyncMock.mockReturnValue("[SUCCESS] - Scheduled task 'BaterPonto' has been removed.\r\n");
      mockExecFileResponses(execFileMock, registryResponse([]));

      await expect(toggleScheduledTask(SCRIPT, false)).resolves.toBeUndefined();
      expect(execFileSyncMock).toHaveBeenCalledWith(
        "powershell",
        expect.arrayContaining(["-Remove"]),
        expect.anything(),
      );
    });

    it("throws the administrator error when the task is still registered after access was denied", async () => {
      execFileSyncMock.mockReturnValue(
        "Unregister-ScheduledTask : Access is denied.\r\n[SUCCESS] - Scheduled task 'BaterPonto' has been removed.\r\n",
      );
      mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("BaterPonto")]));

      await expect(toggleScheduledTask(SCRIPT, false)).rejects.toThrow(
        "Administrator privileges are required to enable or disable Windows scheduled tasks.",
      );
    });

    it("throws when the task is still registered after disabling", async () => {
      execFileSyncMock.mockReturnValue("[SUCCESS] - Scheduled task 'BaterPonto' has been removed.\r\n");
      mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("BaterPonto")]));

      await expect(toggleScheduledTask(SCRIPT, false)).rejects.toThrow(
        "The Windows scheduled task is still registered after trying to remove it.",
      );
    });

    it("rejects invalid stored action names before running the script", async () => {
      vi.mocked(parseScheduledTaskContent).mockReturnValue(buildTaskRecord({ actionName: "Lançar" }));

      await expect(toggleScheduledTask(SCRIPT, true)).rejects.toThrow("ASCII letters");
      expect(execFileSyncMock).not.toHaveBeenCalled();
    });
  });
});
