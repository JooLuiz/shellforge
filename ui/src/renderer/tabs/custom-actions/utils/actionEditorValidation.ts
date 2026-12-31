import type { ActionConfig, ActionStep, AppConfig, ProtectedDeletePaths, StepPath } from "../../../../shared/types";
import { STEP_FIELD_DEFINITIONS } from "../constants";
import type { ActionEditorDraft } from "../types";
import { collectRequiredArgs } from "./actionConfigUtils";
import { getStepAtPath } from "./stepPath";
import {
  buildSelfInvocationTokens,
  shellStepInvokesSelf,
} from "./shellSelfInvocationUtils";
import { collectStepsWithPaths } from "../../../../shared/stepTreeTraversal";
import { getActionSteps, isRecord } from "./stepUtils";
import { validateShellStepFields } from "./shellStepValidation";
import { validateApiRequestStepFields } from "./apiRequestStepValidation";
import { validateTransformStepFields } from "./transformStepValidation";
import { validateLogStepFields } from "./logStepValidation";
import { validateForEachStepFields } from "./forEachStepValidation";
import { validateIfElseStepFields } from "./ifElseStepValidation";
import { validateWhileStepFields } from "./whileStepValidation";
import { validateLoopControlStep } from "./loopControlValidation";
import { validateRetryStepFields } from "./retryStepValidation";
import { validatePaginationStepFields } from "./paginationStepValidation";
import { validatePathStepFields } from "./pathStepValidation";
import { validateWslStepFields } from "./wslStepValidation";
import { validateTemplateDefaultFields } from "./templateDefaultValidation";

export interface ActionEditorValidationIssue {
  stepPath: StepPath;
  fieldKey: string;
  message: string;
}

const IF_ELSE_BRANCH_KEYS = new Set(["then", "else"]);

export function isInsideIfElseBranch(stepPath: StepPath, rootSteps: ActionStep[]): boolean {
  let parentPath: StepPath = [];

  for (const segment of stepPath) {
    if (IF_ELSE_BRANCH_KEYS.has(segment.arrayKey)) {
      const parentStep = getStepAtPath(rootSteps, parentPath);
      if (parentStep?.action === "ifElse") {
        return true;
      }
    }
    parentPath = [...parentPath, segment];
  }

  return false;
}

function resolveShellFieldKey(step: ActionStep): string {
  return step.commands !== undefined ? "commands" : "command";
}

function validateObjectFieldEntries(
  step: ActionStep,
  stepPath: StepPath,
  fieldKey: string,
  fieldLabel: string,
  allowEmptyValues = false,
): ActionEditorValidationIssue[] {
  const fieldValue = step[fieldKey];
  if (!isRecord(fieldValue)) {
    return [];
  }

  const issues: ActionEditorValidationIssue[] = [];

  Object.entries(fieldValue).forEach(([entryKey, entryValue]) => {
    if (entryKey.trim().length === 0) {
      issues.push({
        stepPath,
        fieldKey,
        message: `${fieldLabel}: object entries must have a non-empty key.`,
      });
      return;
    }

    if (!allowEmptyValues && typeof entryValue === "string" && entryValue.trim().length === 0) {
      issues.push({
        stepPath,
        fieldKey,
        message: `${fieldLabel}: entry "${entryKey}" must have a value or be removed.`,
      });
    }
  });

  return issues;
}

function validateInvokeActionArgs(
  step: ActionStep,
  stepPath: StepPath,
  actionRunner: Record<string, ActionConfig>,
): ActionEditorValidationIssue[] {
  const invokedActionName = typeof step.name === "string" ? step.name.trim() : "";
  if (invokedActionName.length === 0) {
    return [];
  }

  const invokedConfig = actionRunner[invokedActionName];
  if (!invokedConfig) {
    return [];
  }

  const requiredArgNames = collectRequiredArgs(invokedConfig);
  const argsValue = isRecord(step.args) ? step.args : {};
  const issues: ActionEditorValidationIssue[] = [];

  requiredArgNames.forEach((requiredArgName) => {
    const argValue = argsValue[requiredArgName];
    if (typeof argValue !== "string" || argValue.trim().length === 0) {
      issues.push({
        stepPath,
        fieldKey: `args.${requiredArgName}`,
        message: `invokeAction "${invokedActionName}" requires arg "${requiredArgName}" to be filled.`,
      });
    }
  });

  return issues;
}

function validateSelfInvocation(
  step: ActionStep,
  stepPath: StepPath,
  draft: ActionEditorDraft,
  config: AppConfig,
  rootSteps: ActionStep[],
): ActionEditorValidationIssue[] {
  if (isInsideIfElseBranch(stepPath, rootSteps)) {
    return [];
  }

  const currentActionName = draft.actionName.trim();

  if (step.action === "invokeAction") {
    const invokedName = typeof step.name === "string" ? step.name.trim() : "";
    if (invokedName === currentActionName) {
      return [
        {
          stepPath,
          fieldKey: "name",
          message:
            "Action cannot invoke itself outside an ifElse block. Place self-invocation inside then or else.",
        },
      ];
    }
  }

  if (step.action === "shell") {
    const selfInvocationTokens = buildSelfInvocationTokens(draft);

    if (shellStepInvokesSelf(step, selfInvocationTokens)) {
      return [
        {
          stepPath,
          fieldKey: resolveShellFieldKey(step),
          message:
            "Shell command cannot invoke this action outside an ifElse block. Place self-invocation inside then or else.",
        },
      ];
    }
  }

  return [];
}

export function validateActionEditorDraft(
  draft: ActionEditorDraft,
  config: AppConfig,
  protectedDeletePaths?: ProtectedDeletePaths | null,
): ActionEditorValidationIssue[] {
  const rootSteps = getActionSteps(draft.actionConfig);
  const stepsWithPaths = collectStepsWithPaths(rootSteps, [], "steps");
  const issues: ActionEditorValidationIssue[] = [];

  stepsWithPaths.forEach(({ step, path }) => {
    if (step.action === "ifElse") {
      issues.push(...validateIfElseStepFields(step, path));
    }

    if (step.action === "while") {
      issues.push(...validateWhileStepFields(step, path));
    }

    issues.push(...validateLoopControlStep(step, path, rootSteps));

    issues.push(...validateSelfInvocation(step, path, draft, config, rootSteps));
    issues.push(...validateRetryStepFields(step, path));
    issues.push(...validatePaginationStepFields(step, path));
    issues.push(...validatePathStepFields(step, path, protectedDeletePaths));
    issues.push(...validateWslStepFields(step, path));
    issues.push(...validateTemplateDefaultFields(step, path));

    if (step.action === "invokeAction") {
      issues.push(...validateInvokeActionArgs(step, path, config.actionRunner));
    }

    const isShellStep = step.action === "shell";
    if (isShellStep) {
      issues.push(...validateShellStepFields(step, path));
    }

    if (step.action === "apiRequest") {
      issues.push(...validateApiRequestStepFields(step, path));
    }

    if (step.action === "transform") {
      issues.push(...validateTransformStepFields(step, path));
    }

    if (step.action === "forEach") {
      issues.push(...validateForEachStepFields(step, path));
    }

    if (step.action === "log") {
      issues.push(...validateLogStepFields(step, path));
    }

    const fieldDefinitions = STEP_FIELD_DEFINITIONS[step.action] ?? [];
    fieldDefinitions
      .filter((fieldDefinition) => fieldDefinition.type === "object")
      .forEach((fieldDefinition) => {
        // An empty shell env value is valid: it clears that variable for the command. An empty
        // apiRequest form value is sent as "field=".
        const allowEmptyValues =
          (isShellStep && fieldDefinition.key === "env") ||
          (step.action === "apiRequest" && fieldDefinition.key === "form");
        issues.push(
          ...validateObjectFieldEntries(
            step,
            path,
            fieldDefinition.key,
            fieldDefinition.label,
            allowEmptyValues,
          ),
        );
      });
  });

  return issues;
}
