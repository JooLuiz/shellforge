import type { ActionStep } from "../../../../../shared/types";
import type { StepFieldDefinition } from "../../types";

// Shared by ifElse and while; only shown in combined mode (the flat fields have their own editor).
const COMBINED_CONDITION_FIELD: StepFieldDefinition = {
  key: "condition",
  label: "Combined condition (JSON)",
  type: "json",
  hint: 'Rules joined with "and", "or" or "not". Each rule has left, operator and right (no right for exists, fileExists, dirExists; optional flags for matches)',
  example:
    '{ "and": [{ "left": "{{context.ws}}", "operator": "dirExists" }, { "not": { "left": "{{context.name}}", "operator": "matches", "right": "plan", "flags": "i" } }] }',
  visibleWhen: (step: ActionStep) => step.condition !== undefined,
};

export const controlFlowStepFields: Record<string, StepFieldDefinition[]> = {
  wait: [
    {
      key: "ms",
      label: "Milliseconds",
      type: "number",
      hint: "How long to pause execution",
      example: "2000",
    },
  ],
  forEach: [
    {
      key: "list",
      label: "List (JSON array)",
      type: "json",
      supportsInterpolation: true,
      hint: "JSON array or {{context.*}} reference — each item is available as {{context.item}} (or the name set in Item name)",
      example: '{{context.userIds}} or ["apple", "banana"]',
      visibleWhen: (step: ActionStep) => step.count === undefined,
    },
    {
      key: "count",
      label: "Count",
      type: "number",
      hint: "Number of times to repeat the sub-steps",
      example: "5",
      visibleWhen: (step: ActionStep) => step.count !== undefined,
    },
    {
      key: "as",
      label: "Item name",
      type: "string",
      removeWhenEmpty: true,
      hint: "Optional. Exposes {{context.<name>}} and {{context.<name>Index}} instead of item and index, so nested loops can still read this loop's item",
      example: "ticket",
    },
    {
      key: "continueOnError",
      label: "Continue on error",
      type: "boolean",
      hint: "Run every item even when one fails. The step still fails at the end with a list of the failed items; wrap it in tryCatch to go on",
    },
    {
      key: "storeFailuresAs",
      label: "Store failures as",
      type: "string",
      removeWhenEmpty: true,
      hint: "Optional. Saves the failed items as a list of { index, item, error } after the loop (empty list when none failed)",
      example: "failures",
      visibleWhen: (step: ActionStep) => step.continueOnError === true || step.storeFailuresAs !== undefined,
    },
  ],
  while: [
    COMBINED_CONDITION_FIELD,
    {
      key: "maxIterations",
      label: "Max iterations",
      type: "number",
      removeWhenEmpty: true,
      placeholder: "1000",
      hint: "Optional. The step fails when the condition is still true after this many iterations (default 1000)",
    },
    {
      key: "as",
      label: "Index name",
      type: "string",
      removeWhenEmpty: true,
      hint: "Optional. Exposes {{context.<name>Index}} instead of {{context.index}}",
      example: "attempt",
    },
  ],
  break: [],
  continue: [],
  tryCatch: [],
  ifElse: [COMBINED_CONDITION_FIELD],
  fail: [
    {
      key: "message",
      label: "Message",
      type: "string",
      supportsInterpolation: true,
      removeWhenEmpty: true,
      hint: "Optional. Stops the action with this error (caught by tryCatch, or counted as a failed item by forEach Continue on error)",
      example: "{{context.ticket}} has no workspace",
    },
  ],
  log: [
    {
      key: "message",
      label: "Message",
      type: "string",
      supportsInterpolation: true,
      hint: "Text to print with the action name. Objects are printed as JSON and secrets are masked",
      example: "Found {{context.issueCount}} issue(s)",
    },
    {
      key: "level",
      label: "Level",
      type: "select",
      options: ["debug", "info", "warn", "error"],
      emptyOptionLabel: "(default: info)",
      hint: "info, warn and error always print (warn and error to stderr); debug prints only in verbose mode, but its message templates are still resolved (use ?? defaults). error does not stop the action (use fail for that)",
      example: "warn",
    },
  ],
};
