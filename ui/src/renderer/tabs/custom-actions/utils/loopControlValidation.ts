import type { ActionStep, StepPath } from "../../../../shared/types";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import { formatActionTypeLabel } from "./formatActionTypeLabel";
import { getStepAtPath } from "./stepPath";

// Mirrors commands/action-runner/loopControlValidator.js: break/continue must sit inside a while or
// forEach of this action (ifElse/tryCatch in between are fine); forEachElement starts a new scope.

const LOOP_ACTIONS: ReadonlySet<string> = new Set(["while", "forEach"]);
const LOOP_CONTROL_ACTIONS: ReadonlySet<string> = new Set(["break", "continue"]);

export function isInsideLoop(stepPath: StepPath, rootSteps: ActionStep[]): boolean {
  let inside = false;
  let parentPath: StepPath = [];

  for (const segment of stepPath) {
    if (parentPath.length > 0) {
      const parent = getStepAtPath(rootSteps, parentPath);
      if (parent && LOOP_ACTIONS.has(parent.action) && segment.arrayKey === "steps") {
        inside = true;
      } else if (parent?.action === "forEachElement") {
        inside = false;
      }
    }
    parentPath = [...parentPath, segment];
  }

  return inside;
}

export function validateLoopControlStep(
  step: ActionStep,
  stepPath: StepPath,
  rootSteps: ActionStep[],
): ActionEditorValidationIssue[] {
  if (!LOOP_CONTROL_ACTIONS.has(step.action) || isInsideLoop(stepPath, rootSteps)) {
    return [];
  }

  return [
    {
      stepPath,
      fieldKey: "action",
      message: `"${formatActionTypeLabel(step.action)}" must be inside a While or For Each loop (it can be inside If Else or Try Catch within the loop).`,
    },
  ];
}
