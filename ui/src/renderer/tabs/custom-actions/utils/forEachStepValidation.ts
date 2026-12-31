import type { ActionStep, StepPath } from "../../../../shared/types";
import {
  FOR_EACH_AS_NAME_REGEX,
  getLoopVariableNames,
  RESERVED_CONTEXT_NAMES,
} from "../../../../shared/loopVariables";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import { findTemplateDefaultIssue } from "./templateDefaultValidation";

// Mirrors commands/action-runner/controlFlowValidators.js (validateForEachAs, the list default check
// and storeFailuresAs).
// Group 1 is the "?? default" of a list that is exactly one template, e.g. {{context.items ?? []}}.
const WHOLE_TEMPLATE_DEFAULT_REGEX = /^\{\{\s*(?:context|env)\.[^}]*?\?\?([^}]*)\}\}$/;
const LIST_DEFAULT = "[]";

/** Shared with while, which labels the field "Index name". */
export function validateForEachAs(
  step: ActionStep,
  stepPath: StepPath,
  label = "Item name",
): ActionEditorValidationIssue[] {
  if (step.as === undefined) {
    return [];
  }

  if (typeof step.as !== "string" || !FOR_EACH_AS_NAME_REGEX.test(step.as)) {
    return [
      {
        stepPath,
        fieldKey: "as",
        message: `${label} must use only letters, digits and _, and cannot start with a digit.`,
      },
    ];
  }

  if (RESERVED_CONTEXT_NAMES.has(step.as)) {
    return [{ stepPath, fieldKey: "as", message: `${label} cannot be "${step.as}" (reserved).` }];
  }

  return [];
}

// The runner needs an array, so a list fallback can only be []. Skipped when templateDefaultValidation
// already reports the list (missing path, invalid default, brace), which the runner checks first.
function validateForEachListDefault(step: ActionStep, stepPath: StepPath): ActionEditorValidationIssue[] {
  const match = typeof step.list === "string" ? step.list.trim().match(WHOLE_TEMPLATE_DEFAULT_REGEX) : null;

  if (!match || match[1].trim() === LIST_DEFAULT || findTemplateDefaultIssue(step.list) !== null) {
    return [];
  }

  return [{ stepPath, fieldKey: "list", message: "List default must be [] (e.g. {{context.items ?? []}})." }];
}

// Mirrors validateForEachStoreFailuresAs in controlFlowValidators.js.
function validateStoreFailuresAs(step: ActionStep, stepPath: StepPath): ActionEditorValidationIssue[] {
  if (step.storeFailuresAs === undefined) {
    return [];
  }

  const issue = (message: string) => [{ stepPath, fieldKey: "storeFailuresAs", message }];

  if (typeof step.storeFailuresAs !== "string" || !FOR_EACH_AS_NAME_REGEX.test(step.storeFailuresAs)) {
    return issue("Store failures as must use only letters, digits and _, and cannot start with a digit.");
  }

  if (RESERVED_CONTEXT_NAMES.has(step.storeFailuresAs)) {
    return issue(`Store failures as cannot be "${step.storeFailuresAs}" (reserved).`);
  }

  if (getLoopVariableNames(step).includes(step.storeFailuresAs)) {
    return issue(`Store failures as cannot be "${step.storeFailuresAs}" (this loop's item or index name).`);
  }

  if (step.continueOnError !== true) {
    return issue("Store failures as only works with Continue on error turned on.");
  }

  return [];
}

export function validateForEachStepFields(
  step: ActionStep,
  stepPath: StepPath,
): ActionEditorValidationIssue[] {
  return [
    ...validateForEachAs(step, stepPath),
    ...validateForEachListDefault(step, stepPath),
    ...validateStoreFailuresAs(step, stepPath),
  ];
}
