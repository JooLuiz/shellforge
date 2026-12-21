import { EventEmitter } from "node:events";
import { spawn, type ChildProcess } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readConfig } from "./configService";
import { isRunActive, stopRun } from "./customActionRuns";
import { killProcessTree } from "./processTreeKill";
import { getRepoPaths, resolvePredefinedCommandBatPath } from "./repoPaths";
import { runCustomAction, STOP_SETTLE_GRACE_MS } from "./customActionsService";

vi.mock("node:child_process", () => ({ spawn: vi.fn() }));
vi.mock("./configService", () => ({ readConfig: vi.fn() }));
vi.mock("./repoPaths", () => ({ getRepoPaths: vi.fn(), resolvePredefinedCommandBatPath: vi.fn() }));
vi.mock("./processTreeKill", () => ({ killProcessTree: vi.fn() }));

class MockStream extends EventEmitter {
  setEncoding = vi.fn();

  destroy = vi.fn();
}

class MockChildProcess extends EventEmitter {
  pid = 4321;

  stdout = new MockStream();

  stderr = new MockStream();
}

describe("customActionsService stop", () => {
  const killMock = vi.mocked(killProcessTree);
  let childProcess: MockChildProcess;

  function startRun(runId: string): Promise<unknown> {
    return runCustomAction({ runId, actionName: "demo", args: {} });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    childProcess = new MockChildProcess();
    vi.mocked(spawn).mockReturnValue(childProcess as unknown as ChildProcess);
    vi.mocked(getRepoPaths).mockReturnValue({
      userDataRoot: "C:\\data",
      runtimeRoot: "C:\\runtime",
      configPath: "C:\\data\\config\\config.json",
      scheduledTasksDir: "C:\\data\\scheduled-tasks",
    });
    vi.mocked(resolvePredefinedCommandBatPath).mockReturnValue("C:\\runtime\\action-runner.bat");
    vi.mocked(readConfig).mockReturnValue({
      actionRunner: { demo: { steps: [] } },
    } as unknown as ReturnType<typeof readConfig>);
    killMock.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves as stopped after a stop and kills the process tree", async () => {
    const runPromise = startRun("run-stop");

    await expect(stopRun("run-stop")).resolves.toBe(true);
    expect(killMock).toHaveBeenCalledWith(childProcess);
    childProcess.emit("exit", 1);
    childProcess.emit("close", 1);

    await expect(runPromise).resolves.toEqual({ status: "stopped", exitCode: 1 });
    await expect(stopRun("run-stop")).resolves.toBe(false);
    vi.advanceTimersByTime(STOP_SETTLE_GRACE_MS);
    expect(childProcess.stdout.destroy).not.toHaveBeenCalled();
  });

  it("reports success when the run ended normally right after a stop", async () => {
    const runPromise = startRun("run-race");

    await stopRun("run-race");
    childProcess.emit("close", 0);

    await expect(runPromise).resolves.toEqual({ status: "success", exitCode: 0 });
  });

  it("ends a stopped run whose pipes stay open, after the grace period", async () => {
    const runPromise = startRun("run-held");
    const onSettled = vi.fn();
    void runPromise.then(onSettled);

    await stopRun("run-held");
    childProcess.emit("exit", 1);
    await vi.advanceTimersByTimeAsync(STOP_SETTLE_GRACE_MS - 1);
    expect(onSettled).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await expect(runPromise).resolves.toEqual({ status: "stopped", exitCode: 1 });
    expect(childProcess.stdout.destroy).toHaveBeenCalled();
    expect(childProcess.stderr.destroy).toHaveBeenCalled();
    expect(isRunActive("run-held")).toBe(false);
  });

  it("ends a run that already exited but kept its pipes open when stopped", async () => {
    const runPromise = startRun("run-exited");
    childProcess.emit("exit", 0);

    await stopRun("run-exited");
    await vi.advanceTimersByTimeAsync(STOP_SETTLE_GRACE_MS);

    await expect(runPromise).resolves.toEqual({ status: "success", exitCode: 0 });
  });

  it("doesn't end the run early when the process tree couldn't be killed", async () => {
    killMock.mockResolvedValue(false);
    const runPromise = startRun("run-alive");
    const onSettled = vi.fn();
    void runPromise.then(onSettled);

    await expect(stopRun("run-alive")).resolves.toBe(false);
    childProcess.emit("exit", 1);
    await vi.advanceTimersByTimeAsync(STOP_SETTLE_GRACE_MS * 2);
    expect(onSettled).not.toHaveBeenCalled();

    childProcess.emit("close", 1);
    await expect(runPromise).resolves.toEqual({ status: "stopped", exitCode: 1 });
  });

  it("keeps waiting for close on a run that wasn't stopped", async () => {
    const runPromise = startRun("run-normal");
    const onSettled = vi.fn();
    void runPromise.then(onSettled);

    childProcess.emit("exit", 0);
    await vi.advanceTimersByTimeAsync(STOP_SETTLE_GRACE_MS * 2);
    expect(onSettled).not.toHaveBeenCalled();

    childProcess.emit("close", 0);
    await expect(runPromise).resolves.toEqual({ status: "success", exitCode: 0 });
  });
});
