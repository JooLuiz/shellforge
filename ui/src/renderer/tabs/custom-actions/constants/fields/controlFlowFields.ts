import type { ActionStep } from "../../../../../shared/types";
import type { StepFieldDefinition } from "../../types";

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
  ],
  tryCatch: [],
  ifElse: [
    {
      key: "condition",
      label: "Combined condition (JSON)",
      type: "json",
      hint: 'Rules joined with "and", "or" or "not". Each rule has left, operator and right (no right for exists, fileExists, dirExists; optional flags for matches)',
      example:
        '{ "and": [{ "left": "{{context.ws}}", "operator": "dirExists" }, { "not": { "left": "{{context.name}}", "operator": "matches", "right": "plan", "flags": "i" } }] }',
      visibleWhen: (step: ActionStep) => step.condition !== undefined,
    },
  ],
};
