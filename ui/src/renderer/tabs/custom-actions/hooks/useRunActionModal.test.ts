/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RunCustomActionResult, RunOutputEvent } from "../../../../shared/types";
import { STOP_FAILED_MESSAGE, useRunActionModal } from "./useRunActionModal";

interface PendingRun {
  input: { runId: string; verbose?: boolean; args: Record<string, string> };
  resolve: (result: RunCustomActionResult) => void;
  reject: (error: Error) => void;
}

let pendingRuns: PendingRun[];
let emitOutput: (event: RunOutputEvent) => void;
const stopMock = vi.fn();
const unsubscribeMock = vi.fn();

function setupApi(): void {
  pendingRuns = [];
  stopMock.mockReset().mockResolvedValue(true);
  window.api = {
    customActions: {
      run: vi.fn(
        (input: PendingRun["input"]) =>
          new Promise<RunCustomActionResult>((resolve, reject) => {
            pendingRuns.push({ input, resolve, reject });
          }),
      ),
      stop: stopMock,
      onOutput: vi.fn((callback: (event: RunOutputEvent) => void) => {
        emitOutput = callback;
        return unsubscribeMock;
      }),
    },
  } as unknown as typeof window.api;
}

let uuidCounter = 0;

describe("useRunActionModal", () => {
  beforeEach(() => {
    setupApi();
    uuidCounter = 0;
    vi.spyOn(crypto, "randomUUID").mockImplementation(
      () => `run-${String(++uuidCounter)}` as `${string}-${string}-${string}-${string}-${string}`,
    );
  });

  function renderOpenModal() {
    const hook = renderHook(() => useRunActionModal());
    act(() => {
      hook.result.current.openRunModal({
        actionName: "demo",
        actionConfig: { steps: [{ action: "log", message: "{{context.inputArgs.name}}" }] } as never,
      });
    });
    return hook;
  }

  it("shows live output for the current run and the final status", async () => {
    const { result } = renderOpenModal();
    act(() => result.current.setVerbose(true));

    let runPromise: Promise<void> | undefined;
    act(() => {
      runPromise = result.current.runAction();
    });
    expect(result.current.isRunningAction).toBe(true);
    expect(result.current.hasRunStarted).toBe(true);
    expect(pendingRuns[0].input).toMatchObject({ runId: "run-1", verbose: true });

    act(() => {
      emitOutput({ runId: "run-1", chunks: [{ stream: "stdout", text: "hello\nwor" }] });
      emitOutput({ runId: "other", chunks: [{ stream: "stdout", text: "ignored\n" }] });
    });
    expect(result.current.outputLines.map((line) => line.text)).toEqual(["hello", "wor"]);

    await act(async () => {
      pendingRuns[0].resolve({ status: "failed", exitCode: 3 });
      await runPromise;
    });
    expect(result.current.isRunningAction).toBe(false);
    expect(result.current.runActionFeedback).toEqual({
      kind: "failed",
      message: "Action failed (exit code 3).",
    });
    expect(result.current.outputLines.map((line) => line.text)).toEqual(["hello", "wor"]);
  });

  it("stops the run on request and keeps the button state until it ends", async () => {
    const { result } = renderOpenModal();
    let runPromise: Promise<void> | undefined;
    act(() => {
      runPromise = result.current.runAction();
    });

    await act(async () => {
      await result.current.stopAction();
    });
    expect(stopMock).toHaveBeenCalledWith("run-1");
    expect(result.current.isStopping).toBe(true);

    await act(async () => {
      pendingRuns[0].resolve({ status: "stopped", exitCode: 1 });
      await runPromise;
    });
    expect(result.current.isStopping).toBe(false);
    expect(result.current.runActionFeedback?.kind).toBe("stopped");
  });

  it("lets the user retry stop when the stop call fails", async () => {
    const { result } = renderOpenModal();
    act(() => {
      void result.current.runAction();
    });
    stopMock.mockRejectedValueOnce(new Error("ipc"));

    await act(async () => {
      await result.current.stopAction();
    });
    expect(result.current.isStopping).toBe(false);
    expect(result.current.stopErrorMessage).toBe(STOP_FAILED_MESSAGE);
  });

  it("shows an error when the action couldn't be stopped and clears it when the run ends", async () => {
    const { result } = renderOpenModal();
    let runPromise: Promise<void> | undefined;
    act(() => {
      runPromise = result.current.runAction();
    });
    stopMock.mockResolvedValueOnce(false);

    await act(async () => {
      await result.current.stopAction();
    });
    expect(result.current.isStopping).toBe(false);
    expect(result.current.stopErrorMessage).toBe(STOP_FAILED_MESSAGE);

    await act(async () => {
      await result.current.stopAction();
    });
    expect(result.current.stopErrorMessage).toBeNull();
    expect(result.current.isStopping).toBe(true);

    await act(async () => {
      pendingRuns[0].resolve({ status: "stopped", exitCode: 1 });
      await runPromise;
    });
    expect(result.current.stopErrorMessage).toBeNull();
  });

  it("doesn't show a stop error when the run ended while stopping", async () => {
    const { result } = renderOpenModal();
    let runPromise: Promise<void> | undefined;
    act(() => {
      runPromise = result.current.runAction();
    });
    let answerStop: ((value: boolean) => void) | undefined;
    stopMock.mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          answerStop = resolve;
        }),
    );

    let stopPromise: Promise<void> | undefined;
    act(() => {
      stopPromise = result.current.stopAction();
    });
    await act(async () => {
      pendingRuns[0].resolve({ status: "success", exitCode: 0 });
      await runPromise;
      answerStop?.(false);
      await stopPromise;
    });

    expect(result.current.stopErrorMessage).toBeNull();
    expect(result.current.runActionFeedback?.kind).toBe("success");
  });

  it("stops a running action on close and ignores its late output and result", async () => {
    const { result } = renderOpenModal();
    let runPromise: Promise<void> | undefined;
    act(() => {
      runPromise = result.current.runAction();
    });

    act(() => result.current.closeRunModal());
    expect(stopMock).toHaveBeenCalledWith("run-1");
    expect(result.current.runActionName).toBeNull();

    act(() => {
      result.current.openRunModal({ actionName: "demo" });
    });
    act(() => {
      emitOutput({ runId: "run-1", chunks: [{ stream: "stdout", text: "late\n" }] });
    });
    await act(async () => {
      pendingRuns[0].resolve({ status: "stopped", exitCode: 1 });
      await runPromise;
    });

    expect(result.current.outputLines).toEqual([]);
    expect(result.current.runActionFeedback).toBeNull();
    expect(result.current.hasRunStarted).toBe(false);
  });

  it("shows an error when the run can't start and ignores a second click while running", async () => {
    const { result } = renderOpenModal();
    let runPromise: Promise<void> | undefined;
    act(() => {
      runPromise = result.current.runAction();
    });
    await act(async () => {
      await result.current.runAction();
    });
    expect(pendingRuns).toHaveLength(1);

    await act(async () => {
      pendingRuns[0].reject(new Error("spawn failed"));
      await runPromise;
    });
    expect(result.current.runActionFeedback).toEqual({
      kind: "error",
      message: "Execution failed.\nspawn failed",
    });
  });

  it("does nothing without an open modal, and close without a run doesn't stop", async () => {
    const { result, unmount } = renderHook(() => useRunActionModal());

    await act(async () => {
      await result.current.runAction();
      await result.current.stopAction();
    });
    act(() => result.current.closeRunModal());

    expect(window.api.customActions.run).not.toHaveBeenCalled();
    expect(stopMock).not.toHaveBeenCalled();
    unmount();
    expect(unsubscribeMock).toHaveBeenCalled();
  });
});
