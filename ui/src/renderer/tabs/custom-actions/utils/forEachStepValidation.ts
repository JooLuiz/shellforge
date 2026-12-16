import type { ActionStep, StepPath } from "../../../../shared/types";
import { FOR_EACH_AS_NAME_REGEX, RESERVED_CONTEXT_NAMES } from "../../../../shared/loopVariables";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";

// Mirrors commands/action-runner/controlFlowValidators.js (validateForEachAs and the list default check).
// Group 1 is the "?? default" of a list that is exactly one template, e.g. {{context.items ?? []}}.
const WHOLE_TEMPLATE_DEFAULT_REGEX = /^\{\{\s*(?:context|env)\.[^}]*?\?\?([^}]*)\}\}$/;
const LIST_DEFAULT = "[]";

function validateForEachAs(step: ActionStep, stepPath: StepPath): ActionEditorValidationIssue[] {
  if (step.as === undefined) {
    return [];
  }

  if (typeof step.as !== "string" || !FOR_EACH_AS_NAME_REGEX.test(step.as)) {
    return [
      {
        stepPath,
        fieldKey: "as",
        message: "Item name must use only letters, digits and _, and cannot start with a digit.",
      },
    ];
  }

  if (RESERVED_CONTEXT_NAMES.has(step.as)) {
    return [{ stepPath, fieldKey: "as", message: `Item name cannot be "${step.as}" (reserved).` }];
  }

  return [];
}

// The runner needs an array, so a list fallback can only be [].
function validateForEachListDefault(step: ActionStep, stepPath: StepPath): ActionEditorValidationIssue[] {
  const match = typeof step.list === "string" ? step.list.trim().match(WHOLE_TEMPLATE_DEFAULT_REGEX) : null;

  if (!match || match[1].trim() === LIST_DEFAULT) {
    return [];
  }

  return [{ stepPath, fieldKey: "list", message: "List default must be [] (e.g. {{context.items ?? []}})." }];
}

export function validateForEachStepFields(
  step: ActionStep,
  stepPath: StepPath,
): ActionEditorValidationIssue[] {
  return [...validateForEachAs(step, stepPath), ...validateForEachListDefault(step, stepPath)];
}
