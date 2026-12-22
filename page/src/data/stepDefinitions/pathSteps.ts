import type { StepDocEntry } from "./types";

// Sync with commands/action-runner/pathStepValidators.js and listPathsValidator.js.
export const pathStepDefinitions: StepDocEntry[] = [
  {
    action: "listPaths",
    category: "data",
    fields: [
      { key: "path", type: "string", required: "yes", interpolation: true, example: "C:\\\\jira\\\\attachments" },
      { key: "storeAs", type: "string", required: "yes", interpolation: false, example: "plans" },
      { key: "pattern", type: "string", required: "no", interpolation: true, example: "*plan*.md" },
      { key: "type", type: "string", required: "no", interpolation: false, example: "file" },
      { key: "recursive", type: "boolean", required: "no", interpolation: false },
      { key: "maxDepth", type: "number", required: "no", interpolation: false, example: "2" },
      { key: "contains", type: "string", required: "no", interpolation: true, example: ".git" },
      { key: "caseSensitive", type: "boolean", required: "no", interpolation: false },
      { key: "optional", type: "boolean", required: "no", interpolation: false },
      { key: "wslDistro", type: "string", required: "no", interpolation: true, example: "Ubuntu" },
      { key: "wsl", type: "boolean", required: "no", interpolation: false },
      { key: "timeout", type: "number", required: "no", interpolation: false, example: "60000" },
    ],
    exampleJson: `{ "action": "listPaths", "path": "C:\\\\templates", "type": "dir", "contains": ".git", "storeAs": "repos" }`,
  },
  {
    action: "copyPath",
    category: "data",
    fields: [
      { key: "from", type: "string", required: "yes", interpolation: true, example: "C:\\\\templates\\\\repo" },
      { key: "to", type: "string", required: "yes", interpolation: true, example: "C:\\\\workspaces\\\\TICKET-1\\\\repo" },
      { key: "exclude", type: "string[]", required: "no", interpolation: true, example: '["node_modules", "*.log"]' },
      { key: "overwrite", type: "boolean", required: "no", interpolation: false },
      { key: "storeAs", type: "string", required: "no", interpolation: false, example: "workspacePath" },
      { key: "wslDistro", type: "string", required: "no", interpolation: true, example: "Ubuntu" },
      { key: "wsl", type: "boolean", required: "no", interpolation: false },
      { key: "timeout", type: "number", required: "no", interpolation: false, example: "60000" },
    ],
    exampleJson: `{ "action": "copyPath", "from": "{{context.repo.path}}", "to": "C:\\\\workspaces\\\\{{context.ticket}}\\\\{{context.repo.name}}", "exclude": ["node_modules"] }`,
  },
  {
    action: "deletePath",
    category: "data",
    fields: [
      { key: "path", type: "string", required: "yes", interpolation: true, example: "C:\\\\Users\\\\me\\\\.gradle\\\\caches" },
      { key: "recursive", type: "boolean", required: "no", interpolation: false },
      { key: "optional", type: "boolean", required: "no", interpolation: false },
      { key: "storeAs", type: "string", required: "no", interpolation: false, example: "deleteResult" },
      { key: "wslDistro", type: "string", required: "no", interpolation: true, example: "Ubuntu" },
      { key: "wsl", type: "boolean", required: "no", interpolation: false },
      { key: "timeout", type: "number", required: "no", interpolation: false, example: "60000" },
    ],
    exampleJson: `{ "action": "deletePath", "path": "C:\\\\Users\\\\me\\\\.gradle\\\\caches", "recursive": true, "optional": true }`,
  },
  {
    action: "createDir",
    category: "data",
    fields: [
      { key: "path", type: "string", required: "yes", interpolation: true, example: "C:\\\\jira\\\\TICKET-1\\\\attachments" },
      { key: "storeAs", type: "string", required: "no", interpolation: false, example: "ticketFolder" },
      { key: "wslDistro", type: "string", required: "no", interpolation: true, example: "Ubuntu" },
      { key: "wsl", type: "boolean", required: "no", interpolation: false },
      { key: "timeout", type: "number", required: "no", interpolation: false, example: "60000" },
    ],
    exampleJson: `{ "action": "createDir", "path": "C:\\\\jira\\\\{{context.ticket}}\\\\attachments" }`,
  },
];
