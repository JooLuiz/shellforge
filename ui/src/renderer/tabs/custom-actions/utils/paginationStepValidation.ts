import type { ActionStep, StepPath } from "../../../../shared/types";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import {
  MAX_PAGES_LIMIT,
  ON_MAX_PAGES_VALUES,
  PAGINATE_KEYS,
  PAGINATE_LABELS,
  PAGINATE_PATH_KEYS,
  PAGINATE_TYPES,
  TOKEN_IN_VALUES,
  TOKEN_ONLY_KEYS,
} from "../constants/pagination";
import { hasFormConfig, METHODS_WITHOUT_BODY, readStepMethod } from "./apiFormStepValidation";
import { isRecord } from "./stepUtils";

// Mirrors commands/action-runner/apiPaginateValidator.js: one issue at a time, in the same order.
// Each issue names the input it belongs to ("paginate.tokenPath", ...); problems with the option
// as a whole use "paginate" (the Paginate toggle).

interface PaginateIssue {
  fieldKey: string;
  message: string;
}

const issueFor = (fieldKey: string, message: string): PaginateIssue => ({ fieldKey, message });
const includes = (values: readonly string[], value: unknown): boolean =>
  typeof value === "string" && values.includes(value);

function findPathIssue(paginate: Record<string, unknown>): PaginateIssue | null {
  for (const key of PAGINATE_PATH_KEYS) {
    const value = paginate[key];
    if (value === undefined) {
      continue;
    }

    if (typeof value !== "string" || value.trim().length === 0) {
      return issueFor(`paginate.${key}`, `${PAGINATE_LABELS[key]} must not be empty.`);
    }

    if (value.includes("{{")) {
      return issueFor(`paginate.${key}`, `${PAGINATE_LABELS[key]} can't use templates; write the name or path as plain text.`);
    }
  }

  return null;
}

function findTokenIssue(step: ActionStep, paginate: Record<string, unknown>): PaginateIssue | null {
  if (paginate.tokenPath === undefined) {
    return issueFor("paginate.tokenPath", "Token path is required: where the next token is in the response body.");
  }

  if (paginate.tokenParam === undefined) {
    return issueFor("paginate.tokenParam", "Token parameter is required: the name the token is sent back as.");
  }

  if (paginate.tokenIn !== undefined && !includes(TOKEN_IN_VALUES, paginate.tokenIn)) {
    return issueFor("paginate.tokenIn", `Send token in must be one of: ${TOKEN_IN_VALUES.join(", ")}.`);
  }

  if (paginate.tokenIn === "body") {
    if (hasFormConfig(step)) {
      return issueFor("paginate.tokenIn", "Sending the token in the body can't be used with Form fields; send it in the query.");
    }

    if (METHODS_WITHOUT_BODY.includes(readStepMethod(step))) {
      return issueFor("paginate.tokenIn", `Sending the token in the body needs a method with a body (not ${METHODS_WITHOUT_BODY.join(", ")}).`);
    }

    if (!isRecord(step.body)) {
      return issueFor("paginate.tokenIn", "Sending the token in the body needs Body (JSON) to be an object.");
    }
  }

  return null;
}

function findLimitIssue(paginate: Record<string, unknown>): PaginateIssue | null {
  const { maxPages, onMaxPages } = paginate;
  const isValidMaxPages =
    typeof maxPages === "number" && Number.isInteger(maxPages) && maxPages >= 1 && maxPages <= MAX_PAGES_LIMIT;

  if (maxPages !== undefined && !isValidMaxPages) {
    return issueFor("paginate.maxPages", `Max pages must be a whole number from 1 to ${MAX_PAGES_LIMIT}.`);
  }

  if (onMaxPages !== undefined && !includes(ON_MAX_PAGES_VALUES, onMaxPages)) {
    return issueFor("paginate.onMaxPages", `When max pages is reached must be one of: ${ON_MAX_PAGES_VALUES.join(", ")}.`);
  }

  return null;
}

function findPaginateIssue(step: ActionStep): PaginateIssue | null {
  const { paginate } = step;

  if (step.action !== "apiRequest") {
    return issueFor("paginate", `Pagination is only supported on apiRequest steps. Remove the "paginate" field.`);
  }

  if (!isRecord(paginate)) {
    return issueFor("paginate", 'Pagination must be an object like { "tokenPath": "nextPageToken", "tokenParam": "nextPageToken" }.');
  }

  // HEAD returns no body, so the first page would always fail as "not JSON".
  if (readStepMethod(step) === "HEAD") {
    return issueFor("paginate", "Pagination can't be used with method HEAD (it returns no body).");
  }

  const unknownKey = Object.keys(paginate).find((key) => !(PAGINATE_KEYS as readonly string[]).includes(key));
  if (unknownKey !== undefined) {
    return issueFor("paginate", `Pagination has unknown key "${unknownKey}". Supported: ${PAGINATE_KEYS.join(", ")}.`);
  }

  const type = paginate.type ?? "token";
  if (!includes(PAGINATE_TYPES, type)) {
    return issueFor("paginate.type", `Pagination type must be one of: ${PAGINATE_TYPES.join(", ")}.`);
  }

  // Checked before the paths: a token key in link mode should be removed, not filled in.
  if (type === "link") {
    const tokenKey = TOKEN_ONLY_KEYS.find((key) => paginate[key] !== undefined);
    if (tokenKey !== undefined) {
      return issueFor("paginate.type", `${PAGINATE_LABELS[tokenKey]} only applies to token pagination.`);
    }
  }

  const pathIssue = findPathIssue(paginate);
  if (pathIssue !== null) {
    return pathIssue;
  }

  if (type === "token") {
    const tokenIssue = findTokenIssue(step, paginate);
    if (tokenIssue !== null) {
      return tokenIssue;
    }
  }

  return findLimitIssue(paginate);
}

export function validatePaginationStepFields(
  step: ActionStep,
  stepPath: StepPath,
): ActionEditorValidationIssue[] {
  if (step.paginate === undefined) {
    return [];
  }

  const issue = findPaginateIssue(step);
  return issue === null ? [] : [{ stepPath, ...issue }];
}
