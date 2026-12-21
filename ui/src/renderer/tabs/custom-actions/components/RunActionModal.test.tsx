/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { RunActionFeedback } from "../hooks/useRunActionModal";
import type { RunOutputLine } from "../utils/runOutputBuffer";
import { RunActionModal } from "./RunActionModal";

interface RenderOptions {
  hasRunStarted?: boolean;
  isRunningAction?: boolean;
  isStopping?: boolean;
  outputLines?: RunOutputLine[];
  trimmedLineCount?: number;
  runActionFeedback?: RunActionFeedback | null;
  stopErrorMessage?: string | null;
}

function renderModal(options: RenderOptions = {}) {
  const props = {
    closeRunModal: vi.fn(),
    hasRunStarted: options.hasRunStarted ?? false,
    isRunningAction: options.isRunningAction ?? false,
    isStopping: options.isStopping ?? false,
    outputLines: options.outputLines ?? [],
    trimmedLineCount: options.trimmedLineCount ?? 0,
    runAction: vi.fn(async () => undefined),
    runActionFeedback: options.runActionFeedback ?? null,
    runActionName: "demo",
    runArgsDraft: { name: "" },
    setRunArgsDraft: vi.fn(),
    setVerbose: vi.fn(),
    stopAction: vi.fn(async () => undefined),
    stopErrorMessage: options.stopErrorMessage ?? null,
    verbose: false,
  };
  render(<RunActionModal {...props} />);
  return props;
}

describe("RunActionModal", () => {
  it("runs with the verbose option and hides the output before the first run", () => {
    const props = renderModal();

    expect(screen.queryByRole("log")).toBeNull();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(props.setVerbose).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole("button", { name: "Run Now" }));
    expect(props.runAction).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(props.closeRunModal).toHaveBeenCalled();
  });

  it("shows live lines and a Stop button while running", () => {
    const props = renderModal({
      hasRunStarted: true,
      isRunningAction: true,
      outputLines: [
        { stream: "stdout", text: "[INFO] - hello" },
        { stream: "stderr", text: "[WARN] - careful" },
      ],
      trimmedLineCount: 2,
    });

    const log = screen.getByRole("log");
    expect(log.textContent).toContain("[INFO] - hello");
    expect(screen.getByText("[WARN] - careful").className).toContain("run-output-line-stderr");
    expect(screen.getByText("2 earlier lines not shown.")).toBeTruthy();
    expect(screen.getByRole("checkbox")).toHaveProperty("disabled", true);
    expect(screen.getByRole("textbox")).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Running..." })).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(props.stopAction).toHaveBeenCalled();
  });

  it("shows the waiting note, the stopping state and the final status", () => {
    renderModal({ hasRunStarted: true, isRunningAction: true, isStopping: true });
    expect(screen.getByText("Waiting for output...")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Stopping..." })).toHaveProperty("disabled", true);
  });

  it("ignores Escape and a click outside while running, but the ✕ button still closes", () => {
    const props = renderModal({ hasRunStarted: true, isRunningAction: true });

    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.mouseDown(document.querySelector(".modal-backdrop") as Element);
    expect(props.closeRunModal).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /close/i }));
    expect(props.closeRunModal).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape and a click outside when no action runs", () => {
    const props = renderModal();

    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.mouseDown(document.querySelector(".modal-backdrop") as Element);
    expect(props.closeRunModal).toHaveBeenCalledTimes(2);
  });

  it("shows why Stop didn't work", () => {
    renderModal({
      hasRunStarted: true,
      isRunningAction: true,
      stopErrorMessage: "Couldn't stop the action. Try again.",
    });
    expect(screen.getByText("Couldn't stop the action. Try again.").className).toBe("warning-box");
    expect(screen.getByRole("button", { name: "Stop" })).toHaveProperty("disabled", false);
  });

  it("shows a stopped run with its banner", () => {
    renderModal({
      hasRunStarted: true,
      runActionFeedback: { kind: "stopped", message: "Action stopped." },
    });
    expect(screen.getByText("No output.")).toBeTruthy();
    expect(screen.getByText("Action stopped.").className).toContain("run-output-stopped");
  });
});
