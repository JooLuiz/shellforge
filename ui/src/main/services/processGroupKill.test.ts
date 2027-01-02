import type { ChildProcess } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GROUP_KILL_GRACE_MS, killProcessGroup } from "./processGroupKill";

type Signal = NodeJS.Signals | 0;

function createChild(): ChildProcess {
  return { pid: 1234, kill: vi.fn(() => true) } as unknown as ChildProcess;
}

function errnoError(code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(code), { code });
}

/** A fake process.kill: `answers` maps a signal to the error it throws (none = success). */
function createKill(answers: Partial<Record<string, string>> = {}) {
  return vi.fn((_pid: number, signal: Signal) => {
    const code = answers[String(signal)];
    if (code) {
      throw errnoError(code);
    }
  });
}

describe("killProcessGroup", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("sends SIGTERM to the group and resolves once the group is gone", async () => {
    const child = createChild();
    const kill = createKill({ "0": "ESRCH" });

    const result = killProcessGroup(child, { kill });
    await vi.advanceTimersByTimeAsync(100);

    await expect(result).resolves.toBe(true);
    expect(kill.mock.calls[0]).toEqual([-1234, "SIGTERM"]);
    expect(kill).not.toHaveBeenCalledWith(-1234, "SIGKILL");
    expect(child.kill).not.toHaveBeenCalled();
  });

  it("sends SIGKILL after the grace time when the group is still there", async () => {
    const child = createChild();
    const kill = createKill();

    const result = killProcessGroup(child, { kill });
    await vi.advanceTimersByTimeAsync(GROUP_KILL_GRACE_MS);

    await expect(result).resolves.toBe(true);
    expect(kill).toHaveBeenLastCalledWith(-1234, "SIGKILL");
    expect(child.kill).not.toHaveBeenCalled();
  });

  it("counts a group that is already gone as stopped", async () => {
    const child = createChild();
    await expect(killProcessGroup(child, { kill: createKill({ SIGTERM: "ESRCH" }) })).resolves.toBe(true);
    expect(child.kill).not.toHaveBeenCalled();
  });

  it("falls back to killing the child when SIGTERM fails otherwise", async () => {
    const child = createChild();
    await expect(killProcessGroup(child, { kill: createKill({ SIGTERM: "EPERM" }) })).resolves.toBe(false);
    expect(child.kill).toHaveBeenCalledTimes(1);
  });

  it("counts ESRCH on SIGKILL as stopped", async () => {
    const child = createChild();
    const result = killProcessGroup(child, { kill: createKill({ SIGKILL: "ESRCH" }), graceMs: 50 });
    await vi.advanceTimersByTimeAsync(50);
    await expect(result).resolves.toBe(true);
  });

  it("falls back to killing the child when SIGKILL fails otherwise", async () => {
    const child = createChild();
    const kill = createKill({ "0": "EPERM", SIGKILL: "EPERM" });
    const result = killProcessGroup(child, { kill, graceMs: 50, pollMs: 10 });
    await vi.advanceTimersByTimeAsync(50);

    await expect(result).resolves.toBe(false);
    expect(child.kill).toHaveBeenCalledTimes(1);
  });

  it("settles once and clears its timers", async () => {
    const kill = createKill({ "0": "ESRCH" });
    const result = killProcessGroup(createChild(), { kill, pollMs: 10 });
    await vi.advanceTimersByTimeAsync(10);
    await result;

    const callsAfterSettle = kill.mock.calls.length;
    await vi.advanceTimersByTimeAsync(GROUP_KILL_GRACE_MS * 2);
    expect(kill.mock.calls.length).toBe(callsAfterSettle);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("uses process.kill by default", async () => {
    const processKill = vi.spyOn(process, "kill").mockImplementation(() => {
      throw errnoError("ESRCH");
    });

    await expect(killProcessGroup(createChild())).resolves.toBe(true);
    expect(processKill).toHaveBeenCalledWith(-1234, "SIGTERM");
  });
});
