import { describe, expect, it } from "vitest";
import { isRunOutputEvent } from "./runOutputEvent";

describe("isRunOutputEvent", () => {
  it("accepts a well-formed event", () => {
    expect(
      isRunOutputEvent({
        runId: "run-1",
        chunks: [
          { stream: "stdout", text: "a" },
          { stream: "stderr", text: "" },
        ],
      }),
    ).toBe(true);
    expect(isRunOutputEvent({ runId: "run-1", chunks: [] })).toBe(true);
  });

  it("rejects malformed events", () => {
    expect(isRunOutputEvent(null)).toBe(false);
    expect(isRunOutputEvent("run")).toBe(false);
    expect(isRunOutputEvent({ runId: "", chunks: [] })).toBe(false);
    expect(isRunOutputEvent({ runId: 1, chunks: [] })).toBe(false);
    expect(isRunOutputEvent({ runId: "r", chunks: "x" })).toBe(false);
    expect(isRunOutputEvent({ runId: "r", chunks: [null] })).toBe(false);
    expect(isRunOutputEvent({ runId: "r", chunks: [{ stream: "other", text: "a" }] })).toBe(false);
    expect(isRunOutputEvent({ runId: "r", chunks: [{ stream: "stdout", text: 1 }] })).toBe(false);
  });
});
