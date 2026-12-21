import type { RunOutputChunk, RunOutputStream } from "../../../../shared/types";

export const MAX_RUN_OUTPUT_LINES = 5000;
export const MAX_RUN_OUTPUT_PARTIAL_LENGTH = 65536;

export interface RunOutputLine {
  stream: RunOutputStream;
  text: string;
}

export interface RunOutputBuffer {
  lines: RunOutputLine[];
  /** The unfinished last line of each stream, shown until its line break arrives. */
  partial: Record<RunOutputStream, string>;
  /** Lines dropped from the start to keep at most MAX_RUN_OUTPUT_LINES. */
  trimmedLineCount: number;
}

const LINE_BREAK = /\r\n|\n|\r/;

export function createRunOutputBuffer(): RunOutputBuffer {
  return { lines: [], partial: { stdout: "", stderr: "" }, trimmedLineCount: 0 };
}

function trimLines(buffer: RunOutputBuffer, lines: RunOutputLine[]): RunOutputBuffer {
  const overflow = lines.length - MAX_RUN_OUTPUT_LINES;
  if (overflow <= 0) {
    return { ...buffer, lines };
  }
  return {
    ...buffer,
    lines: lines.slice(overflow),
    trimmedLineCount: buffer.trimmedLineCount + overflow,
  };
}

function splitLongPartial(stream: RunOutputStream, partial: string, lines: RunOutputLine[]): string {
  let rest = partial;
  while (rest.length > MAX_RUN_OUTPUT_PARTIAL_LENGTH) {
    lines.push({ stream, text: rest.slice(0, MAX_RUN_OUTPUT_PARTIAL_LENGTH) });
    rest = rest.slice(MAX_RUN_OUTPUT_PARTIAL_LENGTH);
  }
  return rest;
}

/**
 * Adds output in arrival order. A CRLF split across two chunks would read as two breaks,
 * so a trailing "\r" is held in the partial until the next chunk shows what follows it.
 */
export function appendRunOutput(buffer: RunOutputBuffer, chunks: RunOutputChunk[]): RunOutputBuffer {
  const lines = [...buffer.lines];
  const partial = { ...buffer.partial };

  for (const { stream, text } of chunks) {
    const combined = partial[stream] + text;
    const holdsCarriageReturn = combined.endsWith("\r");
    const pieces = (holdsCarriageReturn ? combined.slice(0, -1) : combined).split(LINE_BREAK);
    const unfinished = pieces.pop() ?? "";
    for (const piece of pieces) {
      lines.push({ stream, text: piece });
    }
    const rest = splitLongPartial(stream, unfinished, lines);
    partial[stream] = holdsCarriageReturn ? `${rest}\r` : rest;
  }

  return trimLines({ ...buffer, partial }, lines);
}

function partialText(partial: string): string {
  return partial.endsWith("\r") ? partial.slice(0, -1) : partial;
}

/** Ends the run: unfinished lines become lines and a held "\r" is dropped. */
export function finishRunOutput(buffer: RunOutputBuffer): RunOutputBuffer {
  const lines = [...buffer.lines];
  for (const stream of ["stdout", "stderr"] as const) {
    const text = partialText(buffer.partial[stream]);
    if (text.length > 0) {
      lines.push({ stream, text });
    }
  }
  return trimLines({ ...buffer, partial: { stdout: "", stderr: "" } }, lines);
}

export function visibleRunOutputLines(buffer: RunOutputBuffer): RunOutputLine[] {
  const pendingLines: RunOutputLine[] = [];
  for (const stream of ["stdout", "stderr"] as const) {
    const text = partialText(buffer.partial[stream]);
    if (text.length > 0) {
      pendingLines.push({ stream, text });
    }
  }
  return pendingLines.length === 0 ? buffer.lines : [...buffer.lines, ...pendingLines];
}
