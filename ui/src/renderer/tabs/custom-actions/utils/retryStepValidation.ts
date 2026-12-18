import type { ActionStep, StepPath } from "../../../../shared/types";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import {
  DEFAULT_RETRY_DELAY_MS,
  MAX_RETRY_DELAY_MS,
  MAX_RETRY_TIMES,
  RETRY_ACTIONS,
  RETRY_BACKOFFS,
  RETRY_KEYS,
} from "../constants/retry";
import { isRecord } from "./stepUtils";

// Mirrors commands/action-runner/retryValidator.js: one issue at a time, in the same order.
// Each issue names the input it belongs to ("retry.times", ...) so only that input is highlighted;
// problems with the option as a whole use "retry" (the Retry on failure toggle).

interface RetryIssue {
  fieldKey: string;
  message: string;
}

const issueFor = (fieldKey: string, message: string): RetryIssue => ({ fieldKey, message });

function isIntegerInRange(value: unknown, min: number, max: number): boolean {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function findMaxDelayIssue(retry: Record<string, unknown>): RetryIssue | null {
  if (retry.maxDelayMs === undefined) {
    return null;
  }

  if (retry.backoff !== "linear" && retry.backoff !== "exponential") {
    // On Backoff: the Max delay input is hidden while backoff is fixed.
    return issueFor("retry.backoff", "Max delay only applies to linear or exponential backoff.");
  }

  const delayMs = typeof retry.delayMs === "number" ? retry.delayMs : DEFAULT_RETRY_DELAY_MS;
  if (!isIntegerInRange(retry.maxDelayMs, delayMs, MAX_RETRY_DELAY_MS)) {
    return issueFor(
      "retry.maxDelayMs",
      `Max delay must be a whole number from the delay (${delayMs}) to ${MAX_RETRY_DELAY_MS} ms.`,
    );
  }

  return null;
}

function findRetryIssue(step: ActionStep): RetryIssue | null {
  const { retry } = step;

  if (!RETRY_ACTIONS.has(step.action)) {
    return issueFor("retry", `Retry is not supported on ${step.action} steps. Remove the "retry" field.`);
  }

  if (!isRecord(retry)) {
    return issueFor("retry", 'Retry must be an object like { "times": 2, "delayMs": 1000 }.');
  }

  const unknownKey = Object.keys(retry).find((key) => !(RETRY_KEYS as readonly string[]).includes(key));
  if (unknownKey !== undefined) {
    return issueFor("retry", `Retry has unknown key "${unknownKey}". Supported: ${RETRY_KEYS.join(", ")}.`);
  }

  if (!isIntegerInRange(retry.times, 1, MAX_RETRY_TIMES)) {
    return issueFor(
      "retry.times",
      `Retries must be a whole number from 1 to ${MAX_RETRY_TIMES} (retries after the first attempt).`,
    );
  }

  if (retry.delayMs !== undefined && !isIntegerInRange(retry.delayMs, 0, MAX_RETRY_DELAY_MS)) {
    return issueFor("retry.delayMs", `Delay must be a whole number from 0 to ${MAX_RETRY_DELAY_MS} ms.`);
  }

  if (retry.backoff !== undefined && !(RETRY_BACKOFFS as readonly unknown[]).includes(retry.backoff)) {
    return issueFor("retry.backoff", `Backoff must be one of: ${RETRY_BACKOFFS.join(", ")}.`);
  }

  const maxDelayIssue = findMaxDelayIssue(retry);
  if (maxDelayIssue !== null) {
    return maxDelayIssue;
  }

  if (step.action === "invokeAction" && step.continueOnError === true) {
    return issueFor(
      "retry",
      "Retry can't be used with Continue on error: the child's failure is ignored, so it is never retried.",
    );
  }

  return null;
}

export function validateRetryStepFields(
  step: ActionStep,
  stepPath: StepPath,
): ActionEditorValidationIssue[] {
  if (step.retry === undefined) {
    return [];
  }

  const issue = findRetryIssue(step);
  return issue === null ? [] : [{ stepPath, ...issue }];
}
