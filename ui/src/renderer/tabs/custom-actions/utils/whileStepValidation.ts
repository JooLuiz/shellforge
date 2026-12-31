import type { ActionStep, StepPath } from "../../../../shared/types";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import { validateForEachAs } from "./forEachStepValidation";
import { validateIfElseStepFields } from "./ifElseStepValidation";

// Mirrors commands/action-runner/whileValidator.js.

function isPositiveInteger(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

export function validateWhileStepFields(step: ActionStep, stepPath: StepPath): ActionEditorValidationIssue[] {
  // Every ifElse condition message starts with the literal "ifElse", so renaming the prefix is enough.
  const conditionIssues = validateIfElseStepFields(step, stepPath).map((issue) => ({
    ...issue,
    message: issue.message.replace(/^ifElse\b/, "while"),
  }));

  const maxIterationsIssues: ActionEditorValidationIssue[] =
    step.maxIterations !== undefined && !isPositiveInteger(step.maxIterations)
      ? [{ stepPath, fieldKey: "maxIterations", message: "Max iterations must be a positive whole number." }]
      : [];

  return [...conditionIssues, ...validateForEachAs(step, stepPath, "Index name"), ...maxIterationsIssues];
}
