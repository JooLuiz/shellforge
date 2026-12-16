import type { ActionStep } from "./types";

// Mirrors commands/action-runner/controlFlowValidators.js (forEach "as") and handlers/forEachHandler.js.
export const FOR_EACH_AS_NAME_REGEX = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const RESERVED_CONTEXT_NAMES: ReadonlySet<string> = new Set(["errorMessage"]);

const DEFAULT_LOOP_VARIABLES = ["item", "index"];
const NAMED_INDEX_SUFFIX = "Index";

export function isValidForEachAsName(value: unknown): value is string {
  return typeof value === "string" && FOR_EACH_AS_NAME_REGEX.test(value) && !RESERVED_CONTEXT_NAMES.has(value);
}

/**
 * Context variables a loop step exposes to its sub-steps: `<as>` and `<as>Index` for a forEach
 * with a valid `as`, otherwise `item` and `index`. Empty for any other step.
 */
export function getLoopVariableNames(step: ActionStep): string[] {
  if (step.action === "forEach" && isValidForEachAsName(step.as)) {
    return [step.as, `${step.as}${NAMED_INDEX_SUFFIX}`];
  }

  if (step.action === "forEach" || step.action === "forEachElement") {
    return [...DEFAULT_LOOP_VARIABLES];
  }

  return [];
}
