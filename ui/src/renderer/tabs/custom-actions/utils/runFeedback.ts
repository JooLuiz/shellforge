import type { RunCustomActionResult } from "../../../../shared/types";

export type RunActionFeedbackKind = "success" | "failed" | "stopped" | "error";

export interface RunActionFeedback {
  kind: RunActionFeedbackKind;
  message: string;
}

export function feedbackFromResult(result: RunCustomActionResult): RunActionFeedback {
  if (result.status === "success") {
    return { kind: "success", message: "Action finished successfully." };
  }
  if (result.status === "stopped") {
    return { kind: "stopped", message: "Action stopped." };
  }
  const exitCodeText =
    result.exitCode === null ? "no exit code" : `exit code ${String(result.exitCode)}`;
  return { kind: "failed", message: `Action failed (${exitCodeText}).` };
}

export function feedbackFromError(error: unknown): RunActionFeedback {
  const message = error instanceof Error ? error.message : "Unknown execution error";
  return { kind: "error", message: `Execution failed.\n${message}` };
}
