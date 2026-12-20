import type { ActionStep, StepPath } from "../../../../shared/types";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";

// Mirrors commands/action-runner/transformStepValidator.js. The syntax check runs in the runner's
// validation when the config is saved (it needs node:vm), so it is not repeated here.
const TEMPLATE_IN_EXPRESSION_REGEX = /\{\{\s*(context|env|date)\./;
const MAX_TIMEOUT_MS = 10000;

export function validateTransformStepFields(
  step: ActionStep,
  stepPath: StepPath,
): ActionEditorValidationIssue[] {
  const issues: ActionEditorValidationIssue[] = [];
  const expression = typeof step.expression === "string" ? step.expression : "";

  if (expression.trim().length === 0) {
    issues.push({ stepPath, fieldKey: "expression", message: "Expression is required." });
  } else if (TEMPLATE_IN_EXPRESSION_REGEX.test(expression)) {
    issues.push({
      stepPath,
      fieldKey: "expression",
      message: "Expression cannot use {{...}} templates; read values directly, e.g. context.issues or new Date().",
    });
  }

  const storeAs = typeof step.storeAs === "string" ? step.storeAs.trim() : "";
  if (storeAs.length === 0) {
    issues.push({ stepPath, fieldKey: "storeAs", message: "Store as is required." });
  }

  const timeoutMs = step.timeoutMs;
  const isValidTimeout =
    timeoutMs === undefined ||
    (typeof timeoutMs === "number" && Number.isInteger(timeoutMs) && timeoutMs >= 1 && timeoutMs <= MAX_TIMEOUT_MS);
  if (!isValidTimeout) {
    issues.push({
      stepPath,
      fieldKey: "timeoutMs",
      message: `Timeout must be a whole number from 1 to ${MAX_TIMEOUT_MS} ms.`,
    });
  }

  return issues;
}
