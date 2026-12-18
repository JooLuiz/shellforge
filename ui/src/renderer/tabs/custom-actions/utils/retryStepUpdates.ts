import type { ActionStep } from "../../../../shared/types";
import { DEFAULT_NEW_RETRY, type RetryKey } from "../constants/retry";
import { isRecord } from "./stepUtils";

const WHOLE_NUMBER = /^\d+$/;

/** Turns "Retry on failure" on (adds the default retry) or off (removes the key). */
export function setRetryEnabled(step: ActionStep, enabled: boolean): ActionStep {
  if (!enabled) {
    const stepWithoutRetry = { ...step };
    delete stepWithoutRetry.retry;
    return stepWithoutRetry;
  }

  return isRecord(step.retry) ? step : { ...step, retry: { ...DEFAULT_NEW_RETRY } };
}

/**
 * Only plain digits become a number. Anything else ("1e3", "0x1f", "-5", "2.5") is kept as typed,
 * so the input doesn't jump to another value and validation points at it.
 */
function parseNumberInput(rawValue: string): number | string {
  const trimmed = rawValue.trim();
  return WHOLE_NUMBER.test(trimmed) ? Number(trimmed) : rawValue;
}

/**
 * Sets one retry sub-field from editor input.
 * - backoff (a select with fixed/linear/exponential): stored as picked; leaving linear/exponential
 *   drops maxDelayMs, which only applies to those.
 * - delayMs / maxDelayMs: emptying the input removes the optional key.
 * - times: required, so an empty value is kept for validation to flag.
 */
export function setRetryField(step: ActionStep, key: RetryKey, rawValue: string): ActionStep {
  const retry: Record<string, unknown> = isRecord(step.retry) ? { ...step.retry } : {};

  if (key === "backoff") {
    retry.backoff = rawValue;
    if (rawValue !== "linear" && rawValue !== "exponential") {
      delete retry.maxDelayMs;
    }
  } else if (key !== "times" && rawValue.trim() === "") {
    delete retry[key];
  } else {
    retry[key] = parseNumberInput(rawValue);
  }

  return { ...step, retry };
}
