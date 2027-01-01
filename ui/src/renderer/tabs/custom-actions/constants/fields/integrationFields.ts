import type { ActionStep } from "../../../../../shared/types";
import type { StepFieldDefinition } from "../../types";
import { shellStepFields } from "./shellFields";
import { wslFields } from "./wslFields";

function sendsBody(step: ActionStep): boolean {
  const method = (typeof step.method === "string" ? (step.method as string) : "GET").toUpperCase();
  return !["GET", "HEAD", "OPTIONS"].includes(method);
}

export const integrationStepFields: Record<string, StepFieldDefinition[]> = {
  apiRequest: [
    {
      key: "method",
      label: "Method",
      type: "select",
      options: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"],
      hint: "HTTP verb",
      example: "POST",
    },
    {
      key: "url",
      label: "URL",
      type: "string",
      supportsInterpolation: true,
      hint: "Request URL — supports context interpolation",
      example: "https://api.example.com/users/{{context.userId}}",
    },
    {
      key: "params",
      label: "Params",
      type: "object",
      hint: "Query-string parameters appended to the URL",
      example: "page: 1",
    },
    {
      key: "headers",
      label: "Headers",
      type: "object",
      hint: "HTTP request headers",
      example: "Authorization: Bearer {{context.token}}",
    },
    {
      key: "auth",
      label: "Auth",
      type: "object",
      hint: "Basic-auth credentials — use keys username and password",
      example: "username: admin",
    },
    {
      key: "body",
      label: "Body (JSON)",
      type: "json",
      hint: "Request body sent as JSON. To send form-encoded data, use Form fields instead",
      example: '{ "name": "Alice" }',
      visibleWhen: sendsBody,
    },
    {
      key: "form",
      label: "Form fields",
      type: "object",
      hint: "Fields sent as a form-encoded body (application/x-www-form-urlencoded), e.g. for an OAuth token request. Use instead of Body (JSON); a Content-Type header, if set, must be form-encoded. To build the fields in an earlier step, set form to one {{context.*}} placeholder in the JSON config",
      example: "grant_type: refresh_token",
      allowsPlaceholder: true,
      visibleWhen: (step: ActionStep) => sendsBody(step) || step.form !== undefined,
    },
    {
      key: "storeAs",
      label: "Store as",
      type: "string",
      hint: "Variable name to store the response — shape: { status, headers, body }; with Paginate also items, pageCount and stopReason; when saving to a file also path, bytes and saved (body is null after a save)",
      example: "apiResponse",
    },
    {
      key: "saveTo",
      label: "Save response to file",
      type: "string",
      supportsInterpolation: true,
      removeWhenEmpty: true,
      hint: "Full file path to stream the response body to (e.g. a download), Windows or WSL (/home/... with Run in WSL). Parent folders are created and an existing file is overwritten. Nothing is written on an HTTP error. For a file name from the response, use Save to folder and File name instead",
      example: "C:\\Downloads\\report.pdf",
      visibleWhen: (step: ActionStep) => step.saveToDir === undefined,
    },
    {
      key: "saveToDir",
      label: "Save to folder",
      type: "string",
      supportsInterpolation: true,
      removeWhenEmpty: true,
      hint: "Folder to save the response body in, under File name. Use this when the name comes from data (e.g. a Jira attachment name), so it can't point outside the folder",
      example: "{{context.ticketDir}}\\attachments",
      visibleWhen: (step: ActionStep) => step.saveTo === undefined,
    },
    {
      key: "fileName",
      label: "File name",
      type: "string",
      supportsInterpolation: true,
      removeWhenEmpty: true,
      hint: "Name of the file inside Save to folder: a name only, without folders or \\ / : * ? \" < > |",
      example: "{{context.att.filename}}",
      visibleWhen: (step: ActionStep) => step.saveToDir !== undefined || step.fileName !== undefined,
    },
    ...wslFields({
      visibleWhen: (step: ActionStep) =>
        step.saveTo !== undefined || step.saveToDir !== undefined || step.wsl !== undefined || step.wslDistro !== undefined,
      withTimeout: false,
    }),
    {
      key: "secret",
      label: "Mask stored value",
      type: "boolean",
      hint: "Hide values from the response body in later logs (short fields under 8 characters are not masked). List fields below to mask only those. When saving to a file, this masks the error body stored when nothing is saved",
    },
    {
      key: "secretPaths",
      label: "Only mask these fields",
      type: "stringArray",
      hint: "Response body paths to mask, e.g. access_token or data.refresh_token. Leave empty to mask every value. Masking replaces the value everywhere in the logs, so a value shorter than 4 characters isn't masked (for a listed object, each value inside it needs 8+). Requires Mask stored value",
      example: "data.refresh_token",
      visibleWhen: (step: ActionStep) => step.secret === true || step.secretPaths !== undefined,
    },
    {
      key: "timeout",
      label: "Timeout (ms)",
      type: "number",
      hint: "Max time to wait for a response, in milliseconds",
      example: "10000",
    },
    {
      key: "ignoreHttpErrors",
      label: "Ignore HTTP errors",
      type: "boolean",
      hint: "Continue execution even if the response status is 4xx or 5xx. With Paginate, an error page stops the pagination and keeps the items collected so far",
    },
  ],
  setVariable: [
    {
      key: "source",
      label: "Source",
      type: "string",
      supportsInterpolation: true,
      hint: "Value to store — supports context interpolation",
      example: "{{context.apiResponse.body.token}}",
    },
    {
      key: "storeAs",
      label: "Store as",
      type: "string",
      hint: "Variable name to store the value under",
      example: "authToken",
    },
    {
      key: "secret",
      label: "Mask stored value",
      type: "boolean",
      hint: "Hide this value in later logs",
    },
  ],
  shell: shellStepFields,
  getArguments: [
    {
      key: "required",
      label: "Required args",
      type: "stringArray",
      hint: "Argument names that must be provided when invoking this action",
      example: "username",
    },
    {
      key: "optional",
      label: "Optional args",
      type: "stringArray",
      hint: "Argument names that may be omitted — use defaults to set fallback values",
      example: "retries",
    },
    {
      key: "defaults",
      label: "Defaults",
      type: "object",
      hint: "Fallback values for optional arguments",
      example: "retries: 3",
    },
  ],
  invokeAction: [
    {
      key: "name",
      label: "Action name",
      type: "string",
      hint: "Name of the action to run as a sub-routine",
      example: "loginAction",
    },
    {
      key: "args",
      label: "Args",
      type: "object",
      hint: "Arguments passed to the invoked action — supports context interpolation in values",
      example: "username: {{context.user}}",
    },
    {
      key: "continueOnError",
      label: "Continue on error",
      type: "boolean",
      hint: "Keep running the parent action even if this invocation fails",
    },
    {
      key: "storeAs",
      label: "Store as",
      type: "string",
      hint: "Variable name to store the invoked action's return value",
      example: "loginResult",
    },
  ],
};
