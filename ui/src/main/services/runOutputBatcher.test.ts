import { afterEach, describe, expect, it, vi } from "vitest";
import { createRunOutputBatcher } from "./runOutputBatcher";

describe("runOutputBatcher", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("merges text from the same stream and keeps the order of streams", () => {
    vi.useFakeTimers();
    const send = vi.fn();
    const batcher = createRunOutputBatcher(send, 50);

    batcher.push("stdout", "a");
    batcher.push("stdout", "b");
    batcher.push("stderr", "c");
    batcher.push("stdout", "d");
    vi.advanceTimersByTime(49);
    expect(send).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith([
      { stream: "stdout", text: "ab" },
      { stream: "stderr", text: "c" },
      { stream: "stdout", text: "d" },
    ]);
  });

  it("flushes at once, clears the timer, and sends nothing when empty", () => {
    const timers = { setTimeout: vi.fn(() => "handle"), clearTimeout: vi.fn() };
    const send = vi.fn();
    const batcher = createRunOutputBatcher(send, 50, timers);

    batcher.flush();
    expect(send).not.toHaveBeenCalled();

    batcher.push("stdout", "");
    expect(timers.setTimeout).not.toHaveBeenCalled();

    batcher.push("stdout", "x");
    batcher.push("stdout", "y");
    expect(timers.setTimeout).toHaveBeenCalledTimes(1);

    batcher.flush();
    expect(timers.clearTimeout).toHaveBeenCalledWith("handle");
    expect(send).toHaveBeenCalledWith([{ stream: "stdout", text: "xy" }]);

    batcher.push("stderr", "z");
    expect(timers.setTimeout).toHaveBeenCalledTimes(2);
  });

  it("uses real timers by default", () => {
    vi.useFakeTimers();
    const send = vi.fn();
    const batcher = createRunOutputBatcher(send);
    batcher.push("stderr", "late");
    batcher.flush();
    vi.runAllTimers();
    expect(send).toHaveBeenCalledTimes(1);
  });
});
