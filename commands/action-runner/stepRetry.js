/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as
 * published by the Free Software Foundation, either version 3 of the
 * License, or (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 */

"use strict";

/**
 * Role: Step-level "retry": re-runs a step that threw, waiting between attempts (fixed, linear or
 * exponential backoff). "times" counts the retries after the first attempt (2 = up to 3 attempts).
 * Not in this file: Validating the "retry" option (retryValidator.js) and the step loops that call
 * runWithRetry (runSteps.js, browserHandlers/forEachElementHandler.js).
 * Key dependencies: none.
 * See also: action-runner/retryValidator.js, ui/src/renderer/tabs/custom-actions/constants/retry.ts
 */

// Keep in sync with ui/src/renderer/tabs/custom-actions/constants/retry.ts.
const RETRY_ACTIONS = new Set([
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
const RETRY_BACKOFFS = ["fixed", "linear", "exponential"];
const RETRY_KEYS = ["times", "delayMs", "backoff", "maxDelayMs"];
const DEFAULT_RETRY_DELAY_MS = 1000;
const DEFAULT_RETRY_BACKOFF = "fixed";
const MAX_RETRY_TIMES = 100;
// Also the ceiling for every computed delay: an exponential delay would otherwise grow past
// setTimeout's limit (about 24.8 days), which makes it fire at once.
const MAX_RETRY_DELAY_MS = 3600000;

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Delay before retry number `retryNumber` (1-based), capped by maxDelayMs and the hard ceiling. */
function computeRetryDelay(retry, retryNumber) {
  const delayMs = retry.delayMs ?? DEFAULT_RETRY_DELAY_MS;
  const backoff = retry.backoff ?? DEFAULT_RETRY_BACKOFF;

  let delay = delayMs;
  if (backoff === "linear") {
    delay = delayMs * retryNumber;
  } else if (backoff === "exponential") {
    delay = delayMs * 2 ** (retryNumber - 1);
  }

  const ceiling = Math.min(retry.maxDelayMs ?? MAX_RETRY_DELAY_MS, MAX_RETRY_DELAY_MS);
  return Math.min(delay, ceiling);
}

/**
 * Marks an error that retrying can't fix (a config mistake such as a missing variable or an
 * unknown action), so runWithRetry rethrows it at once. Returns the same error.
 */
function markNotRetryable(error) {
  if (error && typeof error === "object") {
    error.retryable = false;
  }
  return error;
}

function isNotRetryable(error) {
  return Boolean(error) && error.retryable === false;
}

/**
 * Runs `run` and, when `retry` is set, runs it again after each thrown error until it succeeds
 * or the retries run out. The last error is rethrown with "(failed after N attempts)" added.
 * An error marked with markNotRetryable is rethrown as it is, without waiting.
 * `onRetry({ attempt, totalAttempts, delayMs, error })` is called before each wait,
 * `onRecovered({ attempt, totalAttempts })` when an attempt after the first succeeds and
 * `onNotRetried({ attempt, error })` before a not-retryable error is rethrown.
 */
async function runWithRetry(run, retry, { onRetry, onRecovered, onNotRetried, sleep = defaultSleep } = {}) {
  if (!retry) {
    return run();
  }

  const totalAttempts = retry.times + 1;

  for (let attempt = 1; ; attempt++) {
    try {
      const result = await run();
      if (attempt > 1 && onRecovered) {
        onRecovered({ attempt, totalAttempts });
      }
      return result;
    } catch (error) {
      if (isNotRetryable(error)) {
        if (onNotRetried) {
          onNotRetried({ attempt, error });
        }
        throw error;
      }

      if (attempt >= totalAttempts) {
        const message = error?.message ?? String(error);
        throw new Error(`${message} (failed after ${totalAttempts} attempts)`, { cause: error });
      }

      const delayMs = computeRetryDelay(retry, attempt);
      if (onRetry) {
        onRetry({ attempt, totalAttempts, delayMs, error });
      }
      await sleep(delayMs);
    }
  }
}

/**
 * Retry callbacks shared by the step loops. A failed attempt is a warning (printed without -v,
 * masked by the leveled logger); `stepLogInfo` falls back for it when no leveled logger is set.
 * `label` names the step in the warning, e.g. "Step 3 (shell)".
 */
function createRetryCallbacks(resources, stepLogInfo, label) {
  return {
    onRetry: ({ attempt, totalAttempts, delayMs, error }) => {
      const text = `${label} attempt ${attempt}/${totalAttempts} failed: ${error?.message ?? String(error)}. Retrying in ${delayMs}ms`;

      if (typeof resources.logMessage === "function") {
        resources.logMessage("warn", resources.actionName, text);
      } else {
        stepLogInfo(`[warn] ${text}`);
      }
    },
    onRecovered: ({ attempt, totalAttempts }) => {
      stepLogInfo(`succeeded on attempt ${attempt}/${totalAttempts}`);
    },
    onNotRetried: () => {
      stepLogInfo("not retried: this error can't be fixed by retrying");
    },
  };
}

/**
 * Retry options for one step: the shared callbacks plus the handler's own recovery hook.
 * A handler may define `prepareRetry(runtimeContext)`, called once before the first attempt,
 * returning `{ onRecovered }` to undo what its failed attempts left behind (e.g. invokeAction's
 * context.failedStage).
 */
function buildRetryOptions({ resources, handler, step, runtimeContext, stepLogInfo, label }) {
  const callbacks = createRetryCallbacks(resources, stepLogInfo, label);
  const hooks =
    step.retry && typeof handler.prepareRetry === "function" ? handler.prepareRetry(runtimeContext) : null;

  if (!hooks || typeof hooks.onRecovered !== "function") {
    return callbacks;
  }

  return {
    ...callbacks,
    onRecovered: (info) => {
      hooks.onRecovered(info);
      callbacks.onRecovered(info);
    },
  };
}

module.exports = {
  buildRetryOptions,
  createRetryCallbacks,
  markNotRetryable,
  isNotRetryable,
  RETRY_ACTIONS,
  RETRY_BACKOFFS,
  RETRY_KEYS,
  DEFAULT_RETRY_DELAY_MS,
  DEFAULT_RETRY_BACKOFF,
  MAX_RETRY_TIMES,
  MAX_RETRY_DELAY_MS,
  computeRetryDelay,
  runWithRetry,
};
