// Mirrors commands/action-runner/stepRetry.js: keep the action list, backoffs and limits in sync.

export const RETRY_ACTIONS: ReadonlySet<string> = new Set([
  "shell",
  "apiRequest",
  "readFile",
  "writeFile",
  "listPaths",
  "copyPath",
  "deletePath",
  "createDir",
  "invokeAction",
  "navigate",
  "click",
  "type",
  "waitForPageState",
  "setWebStorage",
]);

export const RETRY_BACKOFFS = ["fixed", "linear", "exponential"] as const;
export type RetryBackoff = (typeof RETRY_BACKOFFS)[number];

export const RETRY_KEYS = ["times", "delayMs", "backoff", "maxDelayMs"] as const;
export type RetryKey = (typeof RETRY_KEYS)[number];

export const DEFAULT_RETRY_DELAY_MS = 1000;
export const MAX_RETRY_TIMES = 100;
export const MAX_RETRY_DELAY_MS = 3600000;

/** Added when "Retry on failure" is turned on. */
export const DEFAULT_NEW_RETRY = { times: 2, delayMs: DEFAULT_RETRY_DELAY_MS } as const;

export const RETRY_BACKOFF_HINTS: Record<RetryBackoff, string> = {
  fixed: "Same delay every time (1s, 1s, 1s)",
  linear: "Delay grows by delayMs each retry (1s, 2s, 3s)",
  exponential: "Delay doubles each retry (1s, 2s, 4s); set Max delay to cap it",
};

export function isRetryableAction(action: string): boolean {
  return RETRY_ACTIONS.has(action);
}
