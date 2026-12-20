import type { ActionStep } from "../../../../shared/types";
import { DEFAULT_NEW_PAGINATE, TOKEN_ONLY_KEYS, type PaginateKey } from "../constants/pagination";
import { isRecord } from "./stepUtils";

const WHOLE_NUMBER = /^\d+$/;
// Required for token pagination, so an emptied input is kept for validation to flag.
const REQUIRED_TOKEN_KEYS: readonly PaginateKey[] = ["tokenPath", "tokenParam"];

/** Turns "Paginate" on (adds the default token config) or off (removes the key). */
export function setPaginateEnabled(step: ActionStep, enabled: boolean): ActionStep {
  if (!enabled) {
    const stepWithoutPaginate = { ...step };
    delete stepWithoutPaginate.paginate;
    return stepWithoutPaginate;
  }

  return isRecord(step.paginate) ? step : { ...step, paginate: { ...DEFAULT_NEW_PAGINATE } };
}

/** Only plain digits become a number; anything else is kept as typed so validation points at it. */
function parseNumberInput(rawValue: string): number | string {
  const trimmed = rawValue.trim();
  return WHOLE_NUMBER.test(trimmed) ? Number(trimmed) : rawValue;
}

/**
 * Sets one paginate sub-field from editor input.
 * - type: switching to link drops the token-only keys; switching to token adds the default
 *   token path/parameter when missing.
 * - maxPages: plain digits become a number.
 * - other optional fields: emptying the input removes the key.
 */
export function setPaginateField(step: ActionStep, key: PaginateKey, rawValue: string): ActionStep {
  const paginate: Record<string, unknown> = isRecord(step.paginate) ? { ...step.paginate } : {};

  if (key === "type") {
    paginate.type = rawValue;
    if (rawValue === "link") {
      TOKEN_ONLY_KEYS.forEach((tokenKey) => delete paginate[tokenKey]);
    } else {
      paginate.tokenPath ??= DEFAULT_NEW_PAGINATE.tokenPath;
      paginate.tokenParam ??= DEFAULT_NEW_PAGINATE.tokenParam;
    }
  } else if (rawValue.trim() === "" && !REQUIRED_TOKEN_KEYS.includes(key)) {
    delete paginate[key];
  } else if (key === "maxPages") {
    paginate.maxPages = parseNumberInput(rawValue);
  } else {
    paginate[key] = rawValue;
  }

  return { ...step, paginate };
}
