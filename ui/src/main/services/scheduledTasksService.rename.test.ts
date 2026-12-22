import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ScheduledTaskInput } from "../../shared/types";
import {
  buildTaskRecord,
  mockExecFileResponses,
  registryResponse,
  shellForgeTask,
} from "../../test/scheduledTaskFixtures";
import { parseScheduledTaskContent } from "./ps1Parser";
import { getRepoPaths } from "./repoPaths";
import { buildScheduledTaskCommandArgs, saveScheduledTask } from "./scheduledTasksService";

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

const OLD_FILE = "setup-old-action-task.ps1";
const OLD_PATH = `C:\\repo\\scheduled-tasks\\${OLD_FILE}`;
const NEW_PATH = "C:\\repo\\scheduled-tasks\\setup-new-action-task.ps1";
const RENAME_INPUT: ScheduledTaskInput = {
  actionName: "NewAction",
  triggerTimes: ["08:00"],
  weekdays: ["Monday"],
  command: "bater-ponto",
  originalFileName: OLD_FILE,
};
const REMOVED_OUTPUT = "[SUCCESS] - Scheduled task 'OldAction' has been removed.\r\n";
const CREATED_OUTPUT = "[SUCCESS] - Scheduled task 'NewAction' created successfully!\r\n";
const FAILED_OUTPUT = "[ERROR] - Failed to create the scheduled task.\r\n";

describe("scheduledTasksService: rename", () => {
  const execFileMock = vi.mocked(execFile);
  const execFileSyncMock = vi.mocked(execFileSync);
  const existsSyncMock = vi.mocked(fs.existsSync);
  const unlinkSyncMock = vi.mocked(fs.unlinkSync);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getRepoPaths).mockReturnValue({
      userDataRoot: "C:\\repo",
      runtimeRoot: "C:\\runtime",
      configPath: "C:\\repo\\config\\config.json",
      scheduledTasksDir: "C:\\repo\\scheduled-tasks",
    });
    // The old script exists; the new file exists only once it is written.
    let newFileWritten = false;
    vi.mocked(fs.writeFileSync).mockImplementation(() => {
      newFileWritten = true;
    });
    existsSyncMock.mockImplementation((filePath) => filePath !== NEW_PATH || newFileWritten);
    vi.mocked(fs.readFileSync).mockReturnValue('$TaskName = "OldAction"');
    vi.mocked(parseScheduledTaskContent).mockReturnValue(
      buildTaskRecord({ fileName: OLD_FILE, actionName: "OldAction" }),
    );
    execFileSyncMock.mockImplementation((_file, args) =>
      (args as string[]).includes("-Remove") ? REMOVED_OUTPUT : CREATED_OUTPUT,
    );
  });

  it("checks the old task is gone before registering the new one", async () => {
    mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("OldAction")]), registryResponse([]));

    await expect(saveScheduledTask(RENAME_INPUT)).resolves.toBe("setup-new-action-task.ps1");

    expect(execFileSyncMock.mock.calls.map((call) => call[1])).toEqual([
      buildScheduledTaskCommandArgs(OLD_PATH, false),
      buildScheduledTaskCommandArgs(NEW_PATH, true),
    ]);
    expect(unlinkSyncMock).toHaveBeenCalledTimes(1);
    expect(unlinkSyncMock).toHaveBeenCalledWith(OLD_PATH);
  });

  it("keeps only the old script when the old task is still registered", async () => {
    mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("OldAction")]));

    await expect(saveScheduledTask(RENAME_INPUT)).rejects.toThrow(
      "Could not rename the scheduled task. The Windows scheduled task is still registered after trying to remove it.",
    );

    expect(execFileSyncMock).toHaveBeenCalledTimes(1);
    expect(unlinkSyncMock).toHaveBeenCalledTimes(1);
    expect(unlinkSyncMock).toHaveBeenCalledWith(NEW_PATH);
  });

  it("registers the old task again when the new one can't be registered", async () => {
    mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("OldAction")]), registryResponse([]));
    execFileSyncMock.mockImplementation((_file, args) => {
      const commandArgs = args as string[];
      if (commandArgs.includes("-Remove")) {
        return REMOVED_OUTPUT;
      }
      return commandArgs.includes(NEW_PATH) ? FAILED_OUTPUT : CREATED_OUTPUT;
    });

    await expect(saveScheduledTask(RENAME_INPUT)).rejects.toThrow(
      /^Could not rename the scheduled task\. .* The old task was registered again\.$/,
    );

    expect(execFileSyncMock.mock.calls.map((call) => call[1])).toEqual([
      buildScheduledTaskCommandArgs(OLD_PATH, false),
      buildScheduledTaskCommandArgs(NEW_PATH, true),
      buildScheduledTaskCommandArgs(OLD_PATH, true),
    ]);
    expect(unlinkSyncMock).toHaveBeenCalledTimes(1);
    expect(unlinkSyncMock).toHaveBeenCalledWith(NEW_PATH);
  });

  it("reports when the old task can't be registered again either", async () => {
    mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("OldAction")]), registryResponse([]));
    execFileSyncMock.mockImplementation((_file, args) =>
      (args as string[]).includes("-Remove") ? REMOVED_OUTPUT : FAILED_OUTPUT,
    );

    await expect(saveScheduledTask(RENAME_INPUT)).rejects.toThrow(
      'Registering "OldAction" again also failed, so it is no longer in Task Scheduler:',
    );

    expect(execFileSyncMock).toHaveBeenCalledTimes(3);
    expect(unlinkSyncMock).toHaveBeenCalledTimes(1);
    expect(unlinkSyncMock).toHaveBeenCalledWith(NEW_PATH);
  });

  it("refuses to rename onto another script", async () => {
    existsSyncMock.mockReturnValue(true);

    await expect(saveScheduledTask(RENAME_INPUT)).rejects.toThrow(
      'A scheduled task script named "setup-new-action-task.ps1" already exists. Choose another action name.',
    );

    expect(execFileMock).not.toHaveBeenCalled();
    expect(execFileSyncMock).not.toHaveBeenCalled();
    expect(vi.mocked(fs.writeFileSync)).not.toHaveBeenCalled();
    expect(unlinkSyncMock).not.toHaveBeenCalled();
  });

  it("refuses to create a task onto an existing script", async () => {
    existsSyncMock.mockReturnValue(true);

    await expect(saveScheduledTask({ ...RENAME_INPUT, originalFileName: undefined })).rejects.toThrow(
      'A scheduled task script named "setup-new-action-task.ps1" already exists.',
    );

    expect(vi.mocked(fs.writeFileSync)).not.toHaveBeenCalled();
  });

  it("saves in place when the file name differs only in case", async () => {
    existsSyncMock.mockReturnValue(true);
    mockExecFileResponses(execFileMock, registryResponse([]));

    await expect(
      saveScheduledTask({ ...RENAME_INPUT, originalFileName: "Setup-New-Action-Task.ps1" }),
    ).resolves.toBe("setup-new-action-task.ps1");

    expect(vi.mocked(fs.writeFileSync)).toHaveBeenCalledTimes(1);
    expect(unlinkSyncMock).not.toHaveBeenCalled();
  });
});
