import type { ActionStep, StepPath } from "../../../../shared/types";
import { NESTED_STEP_ARRAY_KEY_SET } from "../../../../shared/stepTreeTraversal";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import { findDateTemplateIssue } from "./dateTemplateValidation";

// Mirrors commands/action-runner/templateDefaultValidator.js and templateDefault.js: a "?? default"
// must be one literal (a quoted string, a number, true, false or []), needs a path before "??", and a
// quoted default can't hold "{" or "}" (the template pattern stops at "}", so it would stay literal).
// {{date.*}} templates are checked first (dateTemplateValidation.ts): a known key and no "??".

const TEMPLATE_REGEX = /\{\{\s*(context|env|date)\.([^}]+)\s*\}\}/g;
// A {{context.*}}/{{env.*}} placeholder whose "??" is followed by a quoted default, plus any "}}" after it.
const QUOTED_DEFAULT_REGEX = /\{\{\s*(?:context|env)\.[^}]*?\?\?\s*('[^']*'|"[^"]*")(\s*\}\})?/g;
const BRACE_CHARACTERS = /[{}]/;
const NUMBER_LITERAL_REGEX = /^-?\d+(\.\d+)?$/;
const DEFAULT_SEPARATOR = "??";

// Fields that are never interpolated (transform rejects templates in its expression).
const RAW_FIELDS_BY_ACTION: Record<string, ReadonlySet<string>> = {
  transform: new Set(["expression"]),
};

function isQuotedString(source: string): boolean {
  const quote = source[0];
  const isQuoted = source.length >= 2 && (quote === "'" || quote === '"') && source.endsWith(quote);
  return isQuoted && !source.slice(1, -1).includes(quote);
}

function isDefaultLiteral(source: string): boolean {
  return (
    isQuotedString(source) ||
    NUMBER_LITERAL_REGEX.test(source) ||
    source === "true" ||
    source === "false" ||
    source === "[]"
  );
}

function findTemplateIssueInString(text: string): string | null {
  const dateIssue = findDateTemplateIssue(text);
  if (dateIssue !== null) {
    return dateIssue;
  }

  for (const [templateText, , rawExpression] of text.matchAll(TEMPLATE_REGEX)) {
    const separatorIndex = rawExpression.indexOf(DEFAULT_SEPARATOR);
    if (separatorIndex === -1) {
      continue;
    }

    if (rawExpression.slice(0, separatorIndex).trim().length === 0) {
      return `Missing path before ?? in "${templateText}".`;
    }

    if (!isDefaultLiteral(rawExpression.slice(separatorIndex + DEFAULT_SEPARATOR.length).trim())) {
      return `Invalid default in "${templateText}": use a quoted string, a number, true, false or [].`;
    }
  }

  for (const [placeholderText, quotedDefault] of text.matchAll(QUOTED_DEFAULT_REGEX)) {
    if (BRACE_CHARACTERS.test(quotedDefault)) {
      return `Default values can't contain "{" or "}": "${placeholderText}".`;
    }
  }

  return null;
}

/** Message for the first "??" problem inside a string, array or object (searched deeply), or null. */
export function findTemplateDefaultIssue(value: unknown): string | null {
  if (typeof value === "string") {
    return findTemplateIssueInString(value);
  }

  const children = Array.isArray(value)
    ? value
    : value !== null && typeof value === "object"
      ? Object.values(value)
      : [];

  for (const child of children) {
    const message = findTemplateDefaultIssue(child);
    if (message !== null) {
      return message;
    }
  }

  return null;
}

// Like the runner (normalizeSteps.js runs validateTemplateDefaults before the forEach checks), every
// field is checked here, including forEach "list"; forEachStepValidation skips its [] rule when this
// check already reports the list, so each problem gets one issue.
export function validateTemplateDefaultFields(
  step: ActionStep,
  stepPath: StepPath,
): ActionEditorValidationIssue[] {
  const rawFields = RAW_FIELDS_BY_ACTION[step.action];
  const issues: ActionEditorValidationIssue[] = [];

  for (const [fieldKey, fieldValue] of Object.entries(step)) {
    if (NESTED_STEP_ARRAY_KEY_SET.has(fieldKey) || rawFields?.has(fieldKey)) {
      continue;
    }

    const message = findTemplateDefaultIssue(fieldValue);
    if (message !== null) {
      issues.push({ stepPath, fieldKey, message });
    }
  }

  return issues;
}
