import type { ActionStep, StepPath } from "../../../../shared/types";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";

// Mirrors commands/action-runner/logStepValidator.js: a missing, empty or blank message is
// required, a message that is not text (null, a number, an object) is invalid.
export const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;

function getMessageIssue(message: unknown): string | null {
  if (message === undefined) {
    return "Message is required.";
  }

  if (typeof message !== "string") {
    return "Message must be text.";
  }

  return message.trim().length === 0 ? "Message is required." : null;
}

export function validateLogStepFields(
  step: ActionStep,
  stepPath: StepPath,
): ActionEditorValidationIssue[] {
  const issues: ActionEditorValidationIssue[] = [];
  const messageIssue = getMessageIssue(step.message);

  if (messageIssue !== null) {
    issues.push({ stepPath, fieldKey: "message", message: messageIssue });
  }

  if (step.level !== undefined && !(LOG_LEVELS as readonly unknown[]).includes(step.level)) {
    issues.push({
      stepPath,
      fieldKey: "level",
      message: `Level must be one of: ${LOG_LEVELS.join(", ")}.`,
    });
  }

  return issues;
}
