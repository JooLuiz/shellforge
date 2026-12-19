import type { ActionConfig, ActionStep } from "../../../../shared/types";
import type { ActionEditorDraft } from "../types";
import { cloneActionConfig, getActionSteps, isActionStep } from "./stepUtils";

export { collectActionArgumentSchema, collectRequiredArgs } from "../../../../shared/actionArgumentSchema";

export function serializeEditorDraft(draft: ActionEditorDraft): string {
  return JSON.stringify(draft);
}

/** Returns a copy of the config with browserProfile set; an empty profile removes the key. */
export function applyBrowserProfile(actionConfig: ActionConfig, profile: string): ActionConfig {
  const trimmedProfile = profile.trim();
  const nextActionConfig = { ...actionConfig };
  if (trimmedProfile.length === 0) {
    delete nextActionConfig.browserProfile;
  } else {
    nextActionConfig.browserProfile = trimmedProfile;
  }
  return nextActionConfig;
}

function mapStepsRecursively(
  steps: ActionStep[],
  mapper: (step: ActionStep) => ActionStep,
): ActionStep[] {
  return steps.map((step) => {
    let mappedStep = mapper({ ...step });
    const nestedStepKeys = ["steps", "try", "catch", "finally", "then", "else"];
    nestedStepKeys.forEach((nestedKey) => {
      const nestedValue = mappedStep[nestedKey];
      if (!Array.isArray(nestedValue)) {
        return;
      }
      const typedNestedSteps = nestedValue.filter(isActionStep);
      mappedStep = {
        ...mappedStep,
        [nestedKey]: mapStepsRecursively(typedNestedSteps, mapper),
      };
    });
    return mappedStep;
  });
}

export function renameInvokeActionReferencesInConfig(
  actionConfig: ActionConfig,
  previousActionName: string,
  nextActionName: string,
): ActionConfig {
  const actionSteps = getActionSteps(actionConfig);
  return {
    ...cloneActionConfig(actionConfig),
    steps: mapStepsRecursively(actionSteps, (step) => {
      if (step.action === "invokeAction" && step.name === previousActionName) {
        return { ...step, name: nextActionName };
      }
      return step;
    }),
  };
}
