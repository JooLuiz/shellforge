import { EventEmitter } from "node:events";
import { spawn, type ChildProcess } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readConfig } from "./configService";
import { isRunActive } from "./customActionRuns";
import { getRepoPaths, resolvePredefinedCommandBatPath } from "./repoPaths";
import { runCustomAction } from "./customActionsService";

vi.mock("node:child_process", () => ({
  spawn: vi.fn(),
}));

vi.mock("./configService", () => ({
  readConfig: vi.fn(),
}));

vi.mock("./repoPaths", () => ({
  getRepoPaths: vi.fn(),
  resolvePredefinedCommandBatPath: vi.fn(),
}));

vi.mock("./processTreeKill", () => ({
  killProcessTree: vi.fn(),
}));

class MockStream extends EventEmitter {
  setEncoding = vi.fn();
}

class MockChildProcess extends EventEmitter {
  pid = 4321;

  stdout = new MockStream();

  stderr = new MockStream();
}

describe("customActionsService", () => {
  const spawnMock = vi.mocked(spawn);
  const readConfigMock = vi.mocked(readConfig);
  const getRepoPathsMock = vi.mocked(getRepoPaths);
  const resolvePredefinedCommandBatPathMock = vi.mocked(resolvePredefinedCommandBatPath);
  let childProcess: MockChildProcess;

  beforeEach(() => {
    vi.clearAllMocks();
    childProcess = new MockChildProcess();
    spawnMock.mockReturnValue(childProcess as unknown as ChildProcess);
    getRepoPathsMock.mockReturnValue({
      userDataRoot: "C:\\user-data\\shellforge-data",
      runtimeRoot: "C:\\runtime\\shellforge-runtime",
      configPath: "C:\\user-data\\shellforge-data\\config\\config.json",
      scheduledTasksDir: "C:\\user-data\\shellforge-data\\scheduled-tasks",
    });
    resolvePredefinedCommandBatPathMock.mockReturnValue(
      "C:\\runtime\\shellforge-runtime\\commands\\action-runner\\action-runner.bat",
    );
    readConfigMock.mockReturnValue({
      actionRunner: {
        "lancar-horas": {
          steps: [{ action: "wait", ms: 1 }],
        },
      },
      ui: {
        predefinedCommands: {},
        customActions: {},
      },
    } as unknown as ReturnType<typeof readConfig>);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("spawns action-runner from the bat directory while keeping user data env", async () => {
    const runPromise = runCustomAction(
      {
        runId: "run-1",
        actionName: "lancar-horas",
        args: { message: "hello", empty: "  " },
      },
      { platform: "win32" },
    );

    childProcess.emit("close", 0);

    await expect(runPromise).resolves.toEqual({ status: "success", exitCode: 0 });
    expect(spawnMock).toHaveBeenCalledWith(
      "C:\\runtime\\shellforge-runtime\\commands\\action-runner\\action-runner.bat",
      ["--action=lancar-horas", "--arg.message=hello"],
      expect.objectContaining({
        cwd: "C:\\runtime\\shellforge-runtime\\commands\\action-runner",
        shell: true,
        windowsHide: true,
        env: expect.objectContaining({
          SHELLFORGE_USER_DATA: "C:\\user-data\\shellforge-data",
        }),
      }),
    );
    expect(spawnMock.mock.calls[0][2]).not.toHaveProperty("detached");
    expect(childProcess.stdout.setEncoding).toHaveBeenCalledWith("utf8");
    expect(childProcess.stderr.setEncoding).toHaveBeenCalledWith("utf8");
    expect(isRunActive("run-1")).toBe(false);
  });

  it("spawns action-runner.sh directly and detached on Linux", async () => {
    getRepoPathsMock.mockReturnValue({
      userDataRoot: "/home/me/.config/ShellForge/shellforge-data",
      runtimeRoot: "/opt/sf",
      configPath: "/home/me/.config/ShellForge/shellforge-data/config/config.json",
      scheduledTasksDir: "/home/me/.config/ShellForge/shellforge-data/scheduled-tasks",
    });
    const runPromise = runCustomAction(
      { runId: "run-linux", actionName: "lancar-horas", args: { message: "hello" } },
      { platform: "linux" },
    );

    childProcess.emit("close", 0);

    await expect(runPromise).resolves.toEqual({ status: "success", exitCode: 0 });
    expect(spawnMock).toHaveBeenCalledWith(
      "/opt/sf/commands/action-runner/action-runner.sh",
      ["--action=lancar-horas", "--arg.message=hello"],
      expect.objectContaining({
        cwd: "/opt/sf/commands/action-runner",
        shell: false,
        detached: true,
        env: expect.objectContaining({
          SHELLFORGE_USER_DATA: "/home/me/.config/ShellForge/shellforge-data",
        }),
      }),
    );
    expect(resolvePredefinedCommandBatPathMock).not.toHaveBeenCalled();
  });

  it("passes --verbose when asked", async () => {
    const runPromise = runCustomAction({
      runId: "run-verbose",
      actionName: "lancar-horas",
      args: { message: "hi" },
      verbose: true,
    });
    childProcess.emit("close", 0);
    await runPromise;

    expect(spawnMock.mock.calls[0][1]).toEqual([
      "--action=lancar-horas",
      "--verbose",
      "--arg.message=hi",
    ]);
  });

  it("sends output in batches and flushes it before the result", async () => {
    vi.useFakeTimers();
    const onOutput = vi.fn();
    const runPromise = runCustomAction(
      { runId: "run-output", actionName: "lancar-horas", args: {} },
      { onOutput },
    );

    childProcess.stdout.emit("data", "line 1\n");
    childProcess.stdout.emit("data", "line 2\n");
    childProcess.stderr.emit("data", "warn\n");
    expect(onOutput).not.toHaveBeenCalled();

    vi.advanceTimersByTime(50);
    expect(onOutput).toHaveBeenCalledWith([
      { stream: "stdout", text: "line 1\nline 2\n" },
      { stream: "stderr", text: "warn\n" },
    ]);

    childProcess.stdout.emit("data", "last");
    childProcess.emit("close", 0);
    expect(onOutput).toHaveBeenLastCalledWith([{ stream: "stdout", text: "last" }]);
    await expect(runPromise).resolves.toEqual({ status: "success", exitCode: 0 });
  });

  it("resolves as failed when action-runner exits with a non-zero code", async () => {
    const runPromise = runCustomAction({ runId: "run-fail", actionName: "lancar-horas", args: {} });

    childProcess.emit("close", 1);

    await expect(runPromise).resolves.toEqual({ status: "failed", exitCode: 1 });
  });

  it("rejects when the process can't start and ignores a later close", async () => {
    const runPromise = runCustomAction({ runId: "run-error", actionName: "lancar-horas", args: {} });

    childProcess.emit("error", new Error("spawn ENOENT"));
    childProcess.emit("close", null);

    await expect(runPromise).rejects.toThrow("spawn ENOENT");
    expect(isRunActive("run-error")).toBe(false);
  });

  it("rejects an empty or already running run id", async () => {
    await expect(
      runCustomAction({ runId: " ", actionName: "lancar-horas", args: {} }),
    ).rejects.toThrow("Run id cannot be empty.");

    const runPromise = runCustomAction({ runId: "run-dup", actionName: "lancar-horas", args: {} });
    await expect(
      runCustomAction({ runId: "run-dup", actionName: "lancar-horas", args: {} }),
    ).rejects.toThrow('Run "run-dup" is already running.');

    childProcess.emit("close", 0);
    await runPromise;
  });

  it("rejects an empty or unknown action name", async () => {
    await expect(runCustomAction({ runId: "a", actionName: " ", args: {} })).rejects.toThrow(
      "Action name cannot be empty.",
    );
    await expect(runCustomAction({ runId: "b", actionName: "missing", args: {} })).rejects.toThrow(
      'Action "missing" does not exist in config.',
    );
    expect(spawnMock).not.toHaveBeenCalled();
  });
});
