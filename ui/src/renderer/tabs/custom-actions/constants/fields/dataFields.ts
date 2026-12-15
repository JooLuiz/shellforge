import type { StepFieldDefinition } from "../../types";

export const dataStepFields: Record<string, StepFieldDefinition[]> = {
  transform: [
    {
      key: "expression",
      label: "Expression",
      type: "string",
      multiline: true,
      hint: "One JavaScript expression over context (a copy). Not interpolated: write context.issues, not {{context.issues}}",
      example: "context.issues.filter((issue) => issue.key).map((issue) => issue.key)",
    },
    {
      key: "storeAs",
      label: "Store as",
      type: "string",
      hint: "Variable name to store the result",
      example: "issueKeys",
    },
    {
      key: "timeoutMs",
      label: "Timeout (ms)",
      type: "number",
      removeWhenEmpty: true,
      hint: "Stop the expression after this many milliseconds (1 to 10000, default 1000)",
      example: "1000",
    },
    {
      key: "secret",
      label: "Mask stored value",
      type: "boolean",
      hint: "Hide the result in later logs (values derived from secrets are not masked otherwise)",
    },
  ],
};
