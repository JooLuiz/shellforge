import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ScheduledTaskInput } from "../../shared/types";
import {
  buildTaskRecord,
  failedResponse,
  mockExecFileResponses,
  registryResponse,
  shellForgeTask,
} from "../../test/scheduledTaskFixtures";
import { listScheduledTaskRecords, parseScheduledTaskContent } from "./ps1Parser";
import { getRepoPaths } from "./repoPaths";
import {
  buildScheduledTaskCommandArgs,
  deleteScheduledTask,
  removeLeftoverScheduledTask,
  saveScheduledTask,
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

const BASE_TASK_INPUT: ScheduledTaskInput = {
  actionName: "BaterPonto",
  triggerTimes: ["08:00"],
  weekdays: ["Monday"],
  command: "bater-ponto",
};

const SUCCESS_OUTPUT = "[SUCCESS] - Scheduled task 'BaterPonto' created successfully!\r\n";
const REMOVED_OUTPUT = "[SUCCESS] - Scheduled task 'BaterPonto' has been removed.\r\n";
const SCRIPT = "setup-bater-ponto-task.ps1";
const SCRIPT_PATH = "C:\\repo\\scheduled-tasks\\setup-bater-ponto-task.ps1";

const NEW_ACTION_PATH = "C:\\repo\\scheduled-tasks\\setup-new-action-task.ps1";

describe("scheduledTasksService: save, delete and leftovers", () => {
  const execFileMock = vi.mocked(execFile);
  const execFileSyncMock = vi.mocked(execFileSync);
  const unlinkSyncMock = vi.mocked(fs.unlinkSync);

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
    vi.mocked(listScheduledTaskRecords).mockReturnValue([buildTaskRecord()]);
  });

  describe("saveScheduledTask", () => {
    it("rejects invalid action names", async () => {
      await expect(
        saveScheduledTask({ ...BASE_TASK_INPUT, actionName: "Lançar Horas" }),
      ).rejects.toThrow("Task name must use only ASCII letters");
    });

    it("re-registers the Windows task when saving a registered task", async () => {
      mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("BaterPonto")]));

      const fileName = await saveScheduledTask({
        ...BASE_TASK_INPUT,
        originalFileName: SCRIPT,
        triggerTimes: ["09:00"],
      });

      expect(fileName).toBe(SCRIPT);
      expect(vi.mocked(fs.writeFileSync)).toHaveBeenCalledTimes(1);
      expect(execFileSyncMock).toHaveBeenCalledTimes(1);
      expect(execFileSyncMock).toHaveBeenCalledWith(
        "powershell",
        buildScheduledTaskCommandArgs(SCRIPT_PATH, true),
        expect.objectContaining({ encoding: "utf8", stdio: "pipe" }),
      );
    });

    it("writes the script only when the Windows task is not registered", async () => {
      mockExecFileResponses(execFileMock, registryResponse([]));

      await saveScheduledTask({ ...BASE_TASK_INPUT, originalFileName: SCRIPT });

      expect(vi.mocked(fs.writeFileSync)).toHaveBeenCalledTimes(1);
      expect(execFileSyncMock).not.toHaveBeenCalled();
    });

    it("removes the old Windows task and registers the renamed one when it was registered", async () => {
      mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("OldAction")]), registryResponse([]));
      vi.mocked(parseScheduledTaskContent).mockReturnValue(
        buildTaskRecord({ fileName: "setup-old-action-task.ps1", actionName: "OldAction" }),
      );
      // The new script exists only once it is written.
      let newFileWritten = false;
      vi.mocked(fs.writeFileSync).mockImplementation(() => {
        newFileWritten = true;
      });
      vi.mocked(fs.existsSync).mockImplementation((filePath) => filePath !== NEW_ACTION_PATH || newFileWritten);

      const fileName = await saveScheduledTask({
        ...BASE_TASK_INPUT,
        actionName: "NewAction",
        originalFileName: "setup-old-action-task.ps1",
      });

      expect(fileName).toBe("setup-new-action-task.ps1");
      expect(execFileSyncMock).toHaveBeenCalledTimes(2);
      // Read before saving, then the check that the old task is gone.
      expect(execFileMock).toHaveBeenCalledTimes(2);
      expect(execFileSyncMock).toHaveBeenNthCalledWith(
        1,
        "powershell",
        buildScheduledTaskCommandArgs("C:\\repo\\scheduled-tasks\\setup-old-action-task.ps1", false),
        expect.anything(),
      );
      expect(execFileSyncMock).toHaveBeenNthCalledWith(
        2,
        "powershell",
        buildScheduledTaskCommandArgs("C:\\repo\\scheduled-tasks\\setup-new-action-task.ps1", true),
        expect.anything(),
      );
      expect(unlinkSyncMock).toHaveBeenCalledWith("C:\\repo\\scheduled-tasks\\setup-old-action-task.ps1");
    });

    it("does not touch Windows when a renamed task was not registered", async () => {
      mockExecFileResponses(execFileMock, registryResponse([]));
      vi.mocked(parseScheduledTaskContent).mockReturnValue(
        buildTaskRecord({ fileName: "setup-old-action-task.ps1", actionName: "OldAction" }),
      );
      vi.mocked(fs.existsSync).mockImplementation((filePath) => filePath !== NEW_ACTION_PATH);

      await saveScheduledTask({
        ...BASE_TASK_INPUT,
        actionName: "NewAction",
        originalFileName: "setup-old-action-task.ps1",
      });

      expect(execFileSyncMock).not.toHaveBeenCalled();
      expect(unlinkSyncMock).toHaveBeenCalledWith("C:\\repo\\scheduled-tasks\\setup-old-action-task.ps1");
    });

    it("throws a descriptive error when the Windows update fails after saving the script", async () => {
      mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("BaterPonto")]));
      execFileSyncMock.mockImplementation(() => {
        throw new Error("Access denied");
      });

      await expect(saveScheduledTask({ ...BASE_TASK_INPUT, originalFileName: SCRIPT })).rejects.toThrow(
        "Saved script but failed to update Windows scheduled task. The Windows scheduled task was not registered. Check the task name and try again.",
      );
    });

    it("saves nothing when Task Scheduler can't be read", async () => {
      mockExecFileResponses(execFileMock, failedResponse("timeout"));

      await expect(saveScheduledTask({ ...BASE_TASK_INPUT, originalFileName: SCRIPT })).rejects.toThrow(
        "Could not read Windows Task Scheduler. timeout Nothing was saved.",
      );
      expect(vi.mocked(fs.writeFileSync)).not.toHaveBeenCalled();
      expect(execFileSyncMock).not.toHaveBeenCalled();
      expect(unlinkSyncMock).not.toHaveBeenCalled();
    });
  });

  describe("deleteScheduledTask", () => {
    it("does nothing when the script is already gone", async () => {
      vi.mocked(fs.existsSync).mockReturnValue(false);

      await deleteScheduledTask(SCRIPT, { unregister: true });

      expect(execFileSyncMock).not.toHaveBeenCalled();
      expect(unlinkSyncMock).not.toHaveBeenCalled();
    });

    it("deletes only the script without unregister", async () => {
      await deleteScheduledTask(SCRIPT);

      expect(execFileSyncMock).not.toHaveBeenCalled();
      expect(unlinkSyncMock).toHaveBeenCalledWith(SCRIPT_PATH);
    });

    it("removes the Windows task, checks it is gone, then deletes the script", async () => {
      execFileSyncMock.mockReturnValue(REMOVED_OUTPUT);
      mockExecFileResponses(execFileMock, registryResponse([]));

      await deleteScheduledTask(SCRIPT, { unregister: true });

      expect(execFileSyncMock).toHaveBeenCalledWith(
        "powershell",
        buildScheduledTaskCommandArgs(SCRIPT_PATH, false),
        expect.anything(),
      );
      expect(execFileMock).toHaveBeenCalledTimes(1);
      expect(unlinkSyncMock).toHaveBeenCalledWith(SCRIPT_PATH);
    });

    it("keeps the script when the Windows task could not be removed", async () => {
      execFileSyncMock.mockReturnValue(`Unregister-ScheduledTask : Access is denied.\r\n${REMOVED_OUTPUT}`);
      mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("BaterPonto")]));

      await expect(deleteScheduledTask(SCRIPT, { unregister: true })).rejects.toThrow(
        "Administrator privileges are required to remove Windows scheduled tasks.",
      );
      expect(unlinkSyncMock).not.toHaveBeenCalled();
    });

    it("deletes the script when the removal worked but can't be checked afterwards", async () => {
      execFileSyncMock.mockReturnValue(REMOVED_OUTPUT);
      mockExecFileResponses(execFileMock, failedResponse("timeout"));

      await expect(deleteScheduledTask(SCRIPT, { unregister: true })).resolves.toBeUndefined();
      expect(unlinkSyncMock).toHaveBeenCalledWith(SCRIPT_PATH);
    });

    it("refuses to unregister a script without a task name", async () => {
      vi.mocked(fs.readFileSync).mockReturnValue("# broken script");

      await expect(deleteScheduledTask(SCRIPT, { unregister: true })).rejects.toThrow(
        'has no "$TaskName" assignment',
      );
      expect(execFileSyncMock).not.toHaveBeenCalled();
      expect(unlinkSyncMock).not.toHaveBeenCalled();
    });
  });

  describe("removeLeftoverScheduledTask", () => {
    it("refuses a task that belongs to a script", async () => {
      mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("BaterPonto")]));

      await expect(removeLeftoverScheduledTask("BaterPonto")).rejects.toThrow(
        "now has a ShellForge script",
      );
      expect(execFileMock).toHaveBeenCalledTimes(1);
    });

    it("protects tasks named by scripts that failed to parse", async () => {
      vi.mocked(listScheduledTaskRecords).mockReturnValue([
        buildTaskRecord({ actionName: SCRIPT, taskName: "Broken", parseError: "bad" }),
        buildTaskRecord({ actionName: "setup-x.ps1", parseError: "bad" }),
      ]);
      mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("Broken")]));

      await expect(removeLeftoverScheduledTask("Broken")).rejects.toThrow("now has a ShellForge script");
    });

    it("unregisters a leftover task", async () => {
      mockExecFileResponses(
        execFileMock,
        registryResponse([shellForgeTask("Old Task", "restart")]),
        { stdout: "" },
        registryResponse([]),
      );

      await expect(removeLeftoverScheduledTask("Old Task")).resolves.toBeUndefined();
      expect(execFileMock).toHaveBeenCalledTimes(3);
    });
  });
});
