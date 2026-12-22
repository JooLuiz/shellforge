import type { RunOutputChunk, RunOutputEvent } from "./types";

function isRunOutputChunk(value: unknown): value is RunOutputChunk {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const chunk = value as Record<string, unknown>;
  return (chunk.stream === "stdout" || chunk.stream === "stderr") && typeof chunk.text === "string";
}

/** Checks an output event sent by the main process before the window uses it. */
export function isRunOutputEvent(value: unknown): value is RunOutputEvent {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const event = value as Record<string, unknown>;
  return (
    typeof event.runId === "string" &&
    event.runId.length > 0 &&
    Array.isArray(event.chunks) &&
    event.chunks.every(isRunOutputChunk)
  );
}
