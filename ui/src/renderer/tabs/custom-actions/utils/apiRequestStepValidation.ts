import type { ActionStep, StepPath } from "../../../../shared/types";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import { validateApiFormStepFields } from "./apiFormStepValidation";
import { validateApiSaveToStepFields } from "./apiSaveToStepValidation";

/** apiRequest checks: secretPaths, Form fields and the save-to-file options. */
export function validateApiRequestStepFields(
  step: ActionStep,
  stepPath: StepPath,
): ActionEditorValidationIssue[] {
  return [
    ...validateSecretPathsField(step, stepPath),
    ...validateApiFormStepFields(step, stepPath),
    ...validateApiSaveToStepFields(step, stepPath),
  ];
}

/** Mirrors the runner's validateSecretPaths checks for apiRequest steps. */
function validateSecretPathsField(
  step: ActionStep,
  stepPath: StepPath,
): ActionEditorValidationIssue[] {
  const secretPaths = step.secretPaths;

  if (secretPaths === undefined) {
    return [];
  }

  const isPathList =
    Array.isArray(secretPaths) &&
    secretPaths.every((secretPath) => typeof secretPath === "string" && secretPath.trim().length > 0);

  if (!isPathList) {
    return [
      {
        stepPath,
        fieldKey: "secretPaths",
        message: "Only mask these fields: every entry must be a non-empty path.",
      },
    ];
  }

  if (secretPaths.length > 0 && step.secret !== true) {
    return [
      {
        stepPath,
        fieldKey: "secretPaths",
        message: "Only mask these fields requires Mask stored value.",
      },
    ];
  }

  return [];
}
