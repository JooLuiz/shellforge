import { browserStepDefinitions } from "./browserSteps";
import { controlFlowStepDefinitions } from "./controlFlowSteps";
import { coreStepDefinitions } from "./coreSteps";
import { pathStepDefinitions } from "./pathSteps";
import type { StepDocEntry, StepFieldDoc } from "./types";

export type { StepDocEntry, StepFieldDoc, FieldRequirement } from "./types";
export { actionLevelFields } from "./controlFlowSteps";

// Steps that accept the step-level "retry" option.
// Sync with commands/action-runner/stepRetry.js (RETRY_ACTIONS).
const RETRY_ACTIONS = new Set([
  "shell",
  "apiRequest",
  "readFile",
  "writeFile",
  "listPaths",
  "copyPath",
  "deletePath",
  "createDir",
  "invokeAction",
  "navigate",
  "click",
  "type",
  "waitForPageState",
  "setWebStorage",
]);

const RETRY_FIELD: StepFieldDoc = {
  key: "retry",
  type: "object",
  required: "no",
  interpolation: false,
  example: '{ "times": 2, "delayMs": 1000, "backoff": "linear" }',
};

function withRetryField(entry: StepDocEntry): StepDocEntry {
  return RETRY_ACTIONS.has(entry.action) ? { ...entry, fields: [...entry.fields, RETRY_FIELD] } : entry;
}

export const STEP_DEFINITIONS: StepDocEntry[] = [
  ...browserStepDefinitions,
  ...coreStepDefinitions,
  ...pathStepDefinitions,
  ...controlFlowStepDefinitions,
].map(withRetryField);

export const STEP_DEFINITIONS_BY_CATEGORY = {
  browser: STEP_DEFINITIONS.filter((entry) => entry.category === "browser"),
  timing: STEP_DEFINITIONS.filter((entry) => entry.category === "timing"),
  data: STEP_DEFINITIONS.filter((entry) => entry.category === "data"),
  controlFlow: STEP_DEFINITIONS.filter((entry) => entry.category === "controlFlow"),
};
