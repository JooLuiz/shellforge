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

  it("keeps only the old script when the new task can't be registered", async () => {
    mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("OldAction")]), registryResponse([]));
    execFileSyncMock.mockImplementation((_file, args) =>
      (args as string[]).includes("-Remove") ? REMOVED_OUTPUT : "[ERROR] - Failed to create the scheduled task.\r\n",
    );

    await expect(saveScheduledTask(RENAME_INPUT)).rejects.toThrow("Could not rename the scheduled task.");

    expect(unlinkSyncMock).toHaveBeenCalledTimes(1);
    expect(unlinkSyncMock).toHaveBeenCalledWith(NEW_PATH);
  });

  it("doesn't delete a file that existed before the rename", async () => {
    existsSyncMock.mockReturnValue(true);
    mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("OldAction")]));

    await expect(saveScheduledTask(RENAME_INPUT)).rejects.toThrow("Could not rename the scheduled task.");

    expect(unlinkSyncMock).not.toHaveBeenCalled();
  });
});
