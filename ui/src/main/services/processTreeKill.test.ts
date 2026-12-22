import { EventEmitter } from "node:events";
import { spawn, type ChildProcess } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { killProcessTree } from "./processTreeKill";

vi.mock("node:child_process", () => ({
  spawn: vi.fn(),
}));

function createChild(pid: number | undefined, killResult = true): ChildProcess {
  return { pid, kill: vi.fn(() => killResult) } as unknown as ChildProcess;
}

describe("killProcessTree", () => {
  const spawnMock = vi.mocked(spawn);
  let killer: EventEmitter;

  beforeEach(() => {
    vi.clearAllMocks();
    killer = new EventEmitter();
    spawnMock.mockReturnValue(killer as unknown as ChildProcess);
  });

  it("ends the whole tree with taskkill by its full path on Windows", async () => {
    const child = createChild(1234);

    const killPromise = killProcessTree(child, "win32", { SystemRoot: "D:\\Win" });
    killer.emit("exit", 0);

    await expect(killPromise).resolves.toBe(true);
    expect(spawnMock).toHaveBeenCalledWith(
      "D:\\Win\\System32\\taskkill.exe",
      ["/PID", "1234", "/T", "/F"],
      { windowsHide: true, stdio: "ignore" },
    );
    expect(child.kill).not.toHaveBeenCalled();
  });

  it("doesn't run taskkill once the process exited (its PID may belong to another process)", async () => {
    const exited = { ...createChild(1234), exitCode: 0, signalCode: null } as unknown as ChildProcess;
    const signalled = { ...createChild(1234), exitCode: null, signalCode: "SIGTERM" } as unknown as ChildProcess;

    await expect(killProcessTree(exited, "win32", {})).resolves.toBe(true);
    await expect(killProcessTree(signalled, "win32", {})).resolves.toBe(true);
    expect(spawnMock).not.toHaveBeenCalled();
    expect(exited.kill).not.toHaveBeenCalled();
  });

  it("treats 'no such process' as already stopped and defaults the Windows folder", async () => {
    const killPromise = killProcessTree(createChild(5), "win32", {});
    killer.emit("exit", 128);

    await expect(killPromise).resolves.toBe(true);
    expect(spawnMock.mock.calls[0][0]).toBe("C:\\Windows\\System32\\taskkill.exe");
  });

  it("falls back to killing the child and reports failure when taskkill fails", async () => {
    const child = createChild(1234);
    const killPromise = killProcessTree(child, "win32", { SYSTEMROOT: "E:\\W" });
    killer.emit("exit", 1);

    await expect(killPromise).resolves.toBe(false);
    expect(child.kill).toHaveBeenCalledTimes(1);
    expect(spawnMock.mock.calls[0][0]).toBe("E:\\W\\System32\\taskkill.exe");
  });

  it("falls back when taskkill can't start and settles only once", async () => {
    const child = createChild(1234);
    const killPromise = killProcessTree(child, "win32", {});
    killer.emit("error", new Error("ENOENT"));
    killer.emit("exit", null);

    await expect(killPromise).resolves.toBe(false);
    expect(child.kill).toHaveBeenCalledTimes(1);
  });

  it("kills the child directly elsewhere or without a pid", async () => {
    const linuxChild = createChild(1234);
    await expect(killProcessTree(linuxChild, "linux")).resolves.toBe(true);
    expect(linuxChild.kill).toHaveBeenCalled();

    const childWithoutPid = createChild(undefined, false);
    await expect(killProcessTree(childWithoutPid, "win32")).resolves.toBe(false);
    expect(spawnMock).not.toHaveBeenCalled();
  });
});
