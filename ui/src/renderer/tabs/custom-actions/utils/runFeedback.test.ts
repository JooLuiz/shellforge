import { describe, expect, it } from "vitest";
import { feedbackFromError, feedbackFromResult } from "./runFeedback";

describe("runFeedback", () => {
  it("describes each run result", () => {
    expect(feedbackFromResult({ status: "success", exitCode: 0 })).toEqual({
      kind: "success",
      message: "Action finished successfully.",
    });
    expect(feedbackFromResult({ status: "stopped", exitCode: 1 })).toEqual({
      kind: "stopped",
      message: "Action stopped.",
    });
    expect(feedbackFromResult({ status: "failed", exitCode: 2 })).toEqual({
      kind: "failed",
      message: "Action failed (exit code 2).",
    });
    expect(feedbackFromResult({ status: "failed", exitCode: null }).message).toBe(
      "Action failed (no exit code).",
    );
  });

  it("describes a run that could not start", () => {
    expect(feedbackFromError(new Error("boom"))).toEqual({
      kind: "error",
      message: "Execution failed.\nboom",
    });
    expect(feedbackFromError("x").message).toBe("Execution failed.\nUnknown execution error");
  });
});
