import type { StepDocEntry } from "./types";

export const controlFlowStepDefinitions: StepDocEntry[] = [
  {
    action: "forEach",
    category: "controlFlow",
    nestedKeys: ["steps"],
    fields: [
      { key: "list", type: "json", required: "oneOf", interpolation: true, example: '["apple", "banana"]' },
      { key: "count", type: "number", required: "oneOf", interpolation: false, example: "5" },
      { key: "as", type: "string", required: "no", interpolation: false, example: "ticket" },
      { key: "continueOnError", type: "boolean", required: "no", interpolation: false },
      { key: "storeFailuresAs", type: "string", required: "no", interpolation: false, example: "failures" },
      { key: "steps", type: "step[]", required: "yes", interpolation: false },
    ],
    exampleJson: `{ "action": "forEach", "list": "{{context.userIds}}", "steps": [{ "action": "wait", "ms": 500 }] }`,
  },
  {
    action: "while",
    category: "controlFlow",
    nestedKeys: ["steps"],
    fields: [
      { key: "left", type: "string", required: "conditional", interpolation: true, example: "{{context.status}}" },
      { key: "operator", type: "enum", required: "conditional", interpolation: false, example: "neq" },
      { key: "right", type: "string", required: "conditional", interpolation: true, example: "done" },
      { key: "flags", type: "string", required: "no", interpolation: true, example: "i" },
      { key: "condition", type: "object", required: "conditional", interpolation: true, example: '{ "and": [...] }' },
      { key: "maxIterations", type: "number", required: "no", interpolation: false, example: "30" },
      { key: "as", type: "string", required: "no", interpolation: false, example: "attempt" },
      { key: "steps", type: "step[]", required: "yes", interpolation: false },
    ],
    exampleJson: `{ "action": "while", "left": "{{context.status}}", "operator": "neq", "right": "done", "maxIterations": 30, "steps": [{ "action": "apiRequest", "url": "https://api.example.com/jobs/{{context.jobId}}", "storeAs": "job" }, { "action": "setVariable", "source": "{{context.job.body.status}}", "storeAs": "status" }, { "action": "wait", "ms": 2000 }] }`,
  },
  {
    action: "break",
    category: "controlFlow",
    fields: [],
    exampleJson: `{ "action": "break" }`,
  },
  {
    action: "continue",
    category: "controlFlow",
    fields: [],
    exampleJson: `{ "action": "continue" }`,
  },
  {
    action: "fail",
    category: "controlFlow",
    fields: [
      { key: "message", type: "string", required: "no", interpolation: true, example: "{{context.ticket}} has no workspace" },
    ],
    exampleJson: `{ "action": "fail", "message": "{{context.ticket}} has no workspace" }`,
  },
  {
    action: "log",
    category: "controlFlow",
    fields: [
      { key: "message", type: "string", required: "yes", interpolation: true, example: "Found {{context.issueCount}} issue(s)" },
      { key: "level", type: "string", required: "no", interpolation: false, example: "warn" },
    ],
    exampleJson: `{ "action": "log", "level": "warn", "message": "{{context.ticket}} skipped" }`,
  },
  {
    action: "invokeAction",
    category: "controlFlow",
    fields: [
      { key: "name", type: "string", required: "yes", interpolation: false, example: "loginAction" },
      { key: "args", type: "object", required: "no", interpolation: false, example: '{ "username": "{{context.user}}" }' },
      { key: "continueOnError", type: "boolean", required: "no", interpolation: false },
      { key: "storeAs", type: "string", required: "no", interpolation: false, example: "loginResult" },
    ],
    exampleJson: `{ "action": "invokeAction", "name": "perform-api-request", "args": { "message": "done" } }`,
  },
  {
    action: "tryCatch",
    category: "controlFlow",
    nestedKeys: ["try", "catch", "finally"],
    fields: [
      { key: "try", type: "step[]", required: "yes", interpolation: false },
      { key: "catch", type: "step[]", required: "no", interpolation: false },
      { key: "finally", type: "step[]", required: "no", interpolation: false },
    ],
    exampleJson: `{ "action": "tryCatch", "try": [{ "action": "shell", "command": "risky" }], "catch": [] }`,
  },
  {
    action: "ifElse",
    category: "controlFlow",
    nestedKeys: ["then", "else"],
    fields: [
      { key: "left", type: "string", required: "conditional", interpolation: true, example: "{{context.retries}}" },
      { key: "operator", type: "enum", required: "conditional", interpolation: false, example: "lt" },
      { key: "right", type: "string", required: "conditional", interpolation: true, example: "3" },
      { key: "flags", type: "string", required: "no", interpolation: true, example: "i" },
      { key: "condition", type: "object", required: "conditional", interpolation: true, example: '{ "or": [...] }' },
      { key: "then", type: "step[]", required: "yes", interpolation: false },
      { key: "else", type: "step[]", required: "no", interpolation: false },
    ],
    exampleJson: `{ "action": "ifElse", "left": "{{context.retries}}", "operator": "lt", "right": "3", "then": [] }`,
  },
];

export const actionLevelFields = [
  {
    key: "browserProfile",
    type: "string",
    required: "no" as const,
    interpolation: false,
    example: "my-app-profile",
  },
];
