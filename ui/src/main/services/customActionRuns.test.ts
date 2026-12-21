import type { ChildProcess } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  isRunActive,
  registerRun,
  stopAllRuns,
  stopRun,
  unregisterRun,
  wasStopRequested,
} from "./customActionRuns";
import { killProcessTree } from "./processTreeKill";

vi.mock("./processTreeKill", () => ({
  killProcessTree: vi.fn(),
}));

const childA = { pid: 1 } as unknown as ChildProcess;
const childB = { pid: 2 } as unknown as ChildProcess;

describe("customActionRuns", () => {
  const killMock = vi.mocked(killProcessTree);

  beforeEach(() => {
    vi.clearAllMocks();
    killMock.mockResolvedValue(true);
    unregisterRun("a");
    unregisterRun("b");
  });

  it("tracks runs, marks a stopped run and reports the stop", async () => {
    const onStopped = vi.fn();
    registerRun("a", childA, onStopped);
    expect(isRunActive("a")).toBe(true);
    expect(wasStopRequested("a")).toBe(false);

    await expect(stopRun("a")).resolves.toBe(true);
    expect(wasStopRequested("a")).toBe(true);
    expect(killMock).toHaveBeenCalledWith(childA);
    expect(onStopped).toHaveBeenCalledTimes(1);

    unregisterRun("a");
    expect(isRunActive("a")).toBe(false);
    expect(wasStopRequested("a")).toBe(false);
  });

  it("doesn't report a stop when the process tree couldn't be killed", async () => {
    killMock.mockResolvedValue(false);
    const onStopped = vi.fn();
    registerRun("a", childA, onStopped);

    await expect(stopRun("a")).resolves.toBe(false);
    expect(wasStopRequested("a")).toBe(true);
    expect(onStopped).not.toHaveBeenCalled();
  });

  it("returns false for an unknown run and works without a stop hook", async () => {
    await expect(stopRun("missing")).resolves.toBe(false);
    expect(killMock).not.toHaveBeenCalled();

    registerRun("a", childA);
    await expect(stopRun("a")).resolves.toBe(true);
  });

  it("stops every active run", () => {
    registerRun("a", childA);
    registerRun("b", childB);

    stopAllRuns();

    expect(killMock).toHaveBeenCalledWith(childA);
    expect(killMock).toHaveBeenCalledWith(childB);
  });
});
