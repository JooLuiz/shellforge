import type { RunOutputChunk, RunOutputStream } from "../../shared/types";

export const RUN_OUTPUT_BATCH_INTERVAL_MS = 50;

export interface RunOutputTimers {
  setTimeout: (callback: () => void, delayMs: number) => unknown;
  clearTimeout: (handle: unknown) => void;
}

export interface RunOutputBatcher {
  push: (stream: RunOutputStream, text: string) => void;
  /** Sends what is waiting now (used when the process closes, before the result). */
  flush: () => void;
}

const defaultTimers: RunOutputTimers = {
  setTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * Groups output so a fast command sends one message per interval instead of one per chunk.
 * Text from the same stream in a row is merged; the order of both streams is kept.
 */
export function createRunOutputBatcher(
  send: (chunks: RunOutputChunk[]) => void,
  intervalMs: number = RUN_OUTPUT_BATCH_INTERVAL_MS,
  timers: RunOutputTimers = defaultTimers,
): RunOutputBatcher {
  let pending: RunOutputChunk[] = [];
  let timerHandle: unknown = null;

  const flush = (): void => {
    if (timerHandle !== null) {
      timers.clearTimeout(timerHandle);
      timerHandle = null;
    }
    if (pending.length === 0) {
      return;
    }
    const chunks = pending;
    pending = [];
    send(chunks);
  };

  const push = (stream: RunOutputStream, text: string): void => {
    if (text.length === 0) {
      return;
    }
    const lastChunk = pending[pending.length - 1];
    if (lastChunk && lastChunk.stream === stream) {
      lastChunk.text += text;
    } else {
      pending.push({ stream, text });
    }
    if (timerHandle === null) {
      timerHandle = timers.setTimeout(flush, intervalMs);
    }
  };

  return { push, flush };
}
