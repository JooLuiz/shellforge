import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IPC_CHANNELS } from "./channels";

type Handler = (event: unknown, ...args: unknown[]) => unknown;

const handlers = new Map<string, Handler>();
const runCustomActionMock = vi.fn();
const stopRunMock = vi.fn();

vi.mock("electron", () => ({
  ipcMain: {
    handle: (channel: string, handler: Handler) => handlers.set(channel, handler),
  },
}));

vi.mock("../services/customActionsService", () => ({
  runCustomAction: (...args: unknown[]) => runCustomActionMock(...args),
}));

vi.mock("../services/customActionRuns", () => ({
  stopRun: (...args: unknown[]) => stopRunMock(...args),
}));

class MockSender extends EventEmitter {
  destroyed = false;

  send = vi.fn();

  isDestroyed(): boolean {
    return this.destroyed;
  }
}

describe("custom actions IPC", () => {
  beforeEach(async () => {
    handlers.clear();
    runCustomActionMock.mockReset();
    stopRunMock.mockReset();
    const { registerCustomActionsIpcHandlers } = await import("./customActions");
    registerCustomActionsIpcHandlers();
  });

  it("forwards output to the window that started the run", async () => {
    const sender = new MockSender();
    runCustomActionMock.mockImplementation(async (_input, options) => {
      options.onOutput([{ stream: "stdout", text: "hi\n" }]);
      return { status: "success", exitCode: 0 };
    });

    const result = await handlers.get(IPC_CHANNELS.customActionsRun)?.(
      { sender },
      { runId: "run-1", actionName: "a", args: {} },
    );

    expect(result).toEqual({ status: "success", exitCode: 0 });
    expect(sender.send).toHaveBeenCalledWith(IPC_CHANNELS.customActionsOutput, {
      runId: "run-1",
      chunks: [{ stream: "stdout", text: "hi\n" }],
    });
    expect(sender.listenerCount("destroyed")).toBe(0);
  });

  it("stops the run when its window goes away and sends nothing more", async () => {
    const sender = new MockSender();
    let emitOutput: ((chunks: unknown[]) => void) | undefined;
    let finishRun: (() => void) | undefined;
    runCustomActionMock.mockImplementation(
      (_input, options) =>
        new Promise((resolve) => {
          emitOutput = options.onOutput;
          finishRun = () => resolve({ status: "stopped", exitCode: 1 });
        }),
    );

    const runPromise = handlers.get(IPC_CHANNELS.customActionsRun)?.(
      { sender },
      { runId: "run-2", actionName: "a", args: {} },
    );
    sender.destroyed = true;
    sender.emit("destroyed");
    emitOutput?.([{ stream: "stdout", text: "late" }]);
    finishRun?.();
    await runPromise;

    expect(stopRunMock).toHaveBeenCalledWith("run-2");
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("stops the run when its page reloads, sends nothing more and then stops watching", async () => {
    const sender = new MockSender();
    let emitOutput: ((chunks: unknown[]) => void) | undefined;
    let finishRun: (() => void) | undefined;
    runCustomActionMock.mockImplementation(
      (_input, options) =>
        new Promise((resolve) => {
          emitOutput = options.onOutput;
          finishRun = () => resolve({ status: "stopped", exitCode: 1 });
        }),
    );

    const runPromise = handlers.get(IPC_CHANNELS.customActionsRun)?.(
      { sender },
      { runId: "run-reload", actionName: "a", args: {} },
    );
    sender.emit("did-start-navigation", { isMainFrame: true, isSameDocument: false });
    emitOutput?.([{ stream: "stdout", text: "late" }]);
    finishRun?.();
    await runPromise;

    expect(stopRunMock).toHaveBeenCalledWith("run-reload");
    expect(sender.send).not.toHaveBeenCalled();
    expect(sender.listenerCount("did-start-navigation")).toBe(0);
    expect(sender.listenerCount("render-process-gone")).toBe(0);
  });

  it("does not stop anything for a run without an id", async () => {
    const sender = new MockSender();
    let failRun: (() => void) | undefined;
    runCustomActionMock.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          failRun = () => reject(new Error("Run id cannot be empty."));
        }),
    );

    const runPromise = handlers.get(IPC_CHANNELS.customActionsRun)?.({ sender }, undefined);
    sender.emit("render-process-gone");
    failRun?.();

    await expect(runPromise).rejects.toThrow("Run id cannot be empty.");
    expect(stopRunMock).not.toHaveBeenCalled();
  });

  it("stops a run by id and rejects other input", async () => {
    stopRunMock.mockResolvedValue(true);
    const stopHandler = handlers.get(IPC_CHANNELS.customActionsStop);

    await expect(stopHandler?.({}, "run-3")).resolves.toBe(true);
    await expect(stopHandler?.({}, "")).resolves.toBe(false);
    await expect(stopHandler?.({}, 42)).resolves.toBe(false);
    expect(stopRunMock).toHaveBeenCalledTimes(1);
  });
});
