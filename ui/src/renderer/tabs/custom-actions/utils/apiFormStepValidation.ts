import type { ActionStep, StepPath } from "../../../../shared/types";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import { isRecord } from "./stepUtils";

// Mirrors the "form" checks in commands/action-runner/apiRequestValidator.js, in the same order.
// An empty form ({}, left behind when the last entry is removed) counts as not set. A form that is
// one {{context.*}}/{{env.*}} placeholder (set in the JSON config) has its fields checked at run time.

export const METHODS_WITHOUT_BODY = ["GET", "HEAD", "OPTIONS"];

const FORM_SCALAR_TYPES = ["string", "number", "boolean"];
const FORM_CONTENT_TYPE = "application/x-www-form-urlencoded";
// Mirrors CONTEXT_TEMPLATE_REFERENCE_REGEX in commands/action-runner/interpolateContext.js.
const WHOLE_TEMPLATE_REGEX = /^\{\{\s*(context|env)\.[^}]+\s*\}\}$/;

function isFormScalar(value: unknown): boolean {
  return FORM_SCALAR_TYPES.includes(typeof value);
}

function isFormValue(value: unknown): boolean {
  return Array.isArray(value) ? value.every(isFormScalar) : isFormScalar(value);
}

export function readStepMethod(step: ActionStep): string {
  return (typeof step.method === "string" ? step.method : "GET").toUpperCase();
}

function isFormPlaceholder(form: unknown): boolean {
  return typeof form === "string" && WHOLE_TEMPLATE_REGEX.test(form.trim());
}

/** True when `form` has entries or is one placeholder (which may resolve to entries). */
export function hasFormConfig(step: ActionStep): boolean {
  return (isRecord(step.form) && Object.keys(step.form).length > 0) || isFormPlaceholder(step.form);
}

/** A Content-Type with a template is left for the run-time check. */
function findContentTypeIssue(headers: unknown): string | null {
  if (!isRecord(headers)) {
    return null;
  }

  const headerName = Object.keys(headers).find((name) => name.toLowerCase() === "content-type");
  if (headerName === undefined) {
    return null;
  }

  const contentType = String(headers[headerName]);
  const mediaType = contentType.split(";")[0].trim().toLowerCase();
  if (contentType.includes("{{") || mediaType === FORM_CONTENT_TYPE) {
    return null;
  }

  return `Form fields are sent as ${FORM_CONTENT_TYPE}, but Headers set Content-Type to "${contentType}"; remove the header or use Body (JSON).`;
}

function findFormIssue(step: ActionStep): string | null {
  if (step.form === undefined) {
    return null;
  }

  if (!isRecord(step.form) && !isFormPlaceholder(step.form)) {
    return "Form fields must be a list of field names and values, or one {{context.*}}/{{env.*}} placeholder.";
  }

  if (isRecord(step.form)) {
    const form = step.form;
    const invalidField = Object.keys(form).find((fieldName) => !isFormValue(form[fieldName]));
    if (invalidField !== undefined) {
      return `Form fields: "${invalidField}" must be text, a number, true/false or a list of them.`;
    }
  }

  if (!hasFormConfig(step)) {
    return null;
  }

  if (step.body !== undefined) {
    return "Form fields and Body (JSON) can't be used together; use one of them.";
  }

  if (METHODS_WITHOUT_BODY.includes(readStepMethod(step))) {
    return `Form fields need a method that sends a body (not ${METHODS_WITHOUT_BODY.join(", ")}).`;
  }

  return findContentTypeIssue(step.headers);
}

export function validateApiFormStepFields(step: ActionStep, stepPath: StepPath): ActionEditorValidationIssue[] {
  const message = findFormIssue(step);
  return message ? [{ stepPath, fieldKey: "form", message }] : [];
}
