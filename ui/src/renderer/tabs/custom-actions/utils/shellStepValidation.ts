import type { ActionStep, StepPath } from "../../../../shared/types";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import { isRecord } from "./stepUtils";

const SCALAR_ENV_VALUE_TYPES = new Set(["string", "number", "boolean"]);

/** Mirrors the runner's validateShellStep checks for env, forwardEnvToWsl, outputFormat and liveOutput. */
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

    // Empty names are reported by the shared object-entry check; "=" can't be part of an env name.
    const keyWithEquals = isRecord(envValue) ? Object.keys(envValue).find((envKey) => envKey.includes("=")) : undefined;
    if (keyWithEquals !== undefined) {
      issues.push({
        stepPath,
        fieldKey: "env",
        message: `Environment variables: name "${keyWithEquals}" can't contain "=".`,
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

  const hasOutputFormat = typeof step.outputFormat === "string" && step.outputFormat.length > 0;
  const hasStoreAs = typeof step.storeAs === "string" && step.storeAs.length > 0;
  if (hasOutputFormat && !hasStoreAs) {
    issues.push({
      stepPath,
      fieldKey: "outputFormat",
      message: "Output format requires Store as.",
    });
  }

  // A secret step's stdout is masked only once the command ends, so it can't be printed live.
  if (step.liveOutput === true && step.secret === true) {
    issues.push({
      stepPath,
      fieldKey: "liveOutput",
      message: "Live output can't be used with Mask stored value.",
    });
  }

  return issues;
}
