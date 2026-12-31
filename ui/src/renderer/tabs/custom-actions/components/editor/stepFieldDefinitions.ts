import { NESTED_STEP_ARRAY_KEY_SET } from "../../../../../shared/stepTreeTraversal";
import { STEP_FIELD_DEFINITIONS } from "../../constants";
import { isRetryableAction } from "../../constants/retry";
import { CONDITION_STEP_ACTIONS } from "../../utils/stepModeUpdates";
import type { StepFieldDefinition } from "../../types";
import type { ActionStep } from "../../../../../shared/types";

/**
 * Keys that hold nested step arrays managed exclusively by the visual flow.
 * They are never shown as editable fields in the detail panel.
 */
const VISUAL_FLOW_ONLY_KEYS = NESTED_STEP_ARRAY_KEY_SET;
// Shown by IfElseConditionEditor (single-condition mode), not as generic fields.
const CONDITION_LEAF_KEYS = new Set(["left", "operator", "right", "flags"]);

function isHiddenStepKey(step: ActionStep, fieldKey: string): boolean {
  if (VISUAL_FLOW_ONLY_KEYS.has(fieldKey)) {
    return true;
  }

  if (CONDITION_STEP_ACTIONS.has(step.action) && CONDITION_LEAF_KEYS.has(fieldKey)) {
    return true;
  }

  // Shown by RetryFieldEditor. On other actions it stays a JSON field so it can be seen and removed.
  if (fieldKey === "retry" && isRetryableAction(step.action)) {
    return true;
  }

  return false;
}

export function getFieldDefinitions(step: ActionStep): StepFieldDefinition[] {
  const knownFieldDefinitions = (STEP_FIELD_DEFINITIONS[step.action] ?? []).filter(
    (field) => !field.visibleWhen || field.visibleWhen(step),
  );
  const knownFieldKeys = new Set(knownFieldDefinitions.map((field) => field.key));
  const unknownFieldDefinitions: StepFieldDefinition[] = Object.keys(step)
    .filter(
      (fieldKey) =>
        fieldKey !== "action" &&
        !knownFieldKeys.has(fieldKey) &&
        !isHiddenStepKey(step, fieldKey),
    )
    .map((fieldKey) => ({
      key: fieldKey,
      label: `${fieldKey} (JSON)`,
      type: "json",
    }));
  return [...knownFieldDefinitions, ...unknownFieldDefinitions];
}
