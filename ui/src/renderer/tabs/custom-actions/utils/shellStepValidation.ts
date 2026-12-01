import type { ActionStep, StepPath } from "../../../../shared/types";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import { isRecord } from "./stepUtils";

const SCALAR_ENV_VALUE_TYPES = new Set(["string", "number", "boolean"]);

/** Mirrors the runner's validateShellStep checks for env and forwardEnvToWsl. */
export function validateShellStepFields(
  step: ActionStep,
  stepPath: StepPath,
): ActionEditorValidationIssue[] {
  const issues: ActionEditorValidationIssue[] = [];
  const envValue = step.env;

  if (envValue !== undefined) {
    const hasOnlyScalarValues =
      isRecord(envValue) &&
      Object.values(envValue).every((entryValue) =>
        SCALAR_ENV_VALUE_TYPES.has(typeof entryValue),
      );

    if (!hasOnlyScalarValues) {
      issues.push({
        stepPath,
        fieldKey: "env",
        message: "Environment variables: values must be text, numbers, or booleans.",
      });
    }
  }

  const envEntryCount = isRecord(envValue) ? Object.keys(envValue).length : 0;
  if (step.forwardEnvToWsl === true && envEntryCount === 0) {
    issues.push({
      stepPath,
      fieldKey: "forwardEnvToWsl",
      message: "Forward env to WSL requires at least one environment variable.",
    });
  }

  return issues;
}
