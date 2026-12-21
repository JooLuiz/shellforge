import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import type { RunOutputEvent } from "../../../../shared/types";
import {
  appendRunOutput,
  createRunOutputBuffer,
  finishRunOutput,
  visibleRunOutputLines,
  type RunOutputLine,
} from "../utils/runOutputBuffer";

export interface UseRunOutputResult {
  lines: RunOutputLine[];
  trimmedLineCount: number;
  /** The run whose output is shown; output events from other runs are ignored. */
  currentRunIdRef: MutableRefObject<string | null>;
  start: (runId: string) => void;
  finish: () => void;
  reset: () => void;
}

export function useRunOutput(): UseRunOutputResult {
  const [buffer, setBuffer] = useState(createRunOutputBuffer);
  const currentRunIdRef = useRef<string | null>(null);

  useEffect(() => {
    return window.api.customActions.onOutput((event: RunOutputEvent) => {
      if (event.runId !== currentRunIdRef.current) {
        return;
      }
      setBuffer((previousBuffer) => appendRunOutput(previousBuffer, event.chunks));
    });
  }, []);

  const start = useCallback((runId: string): void => {
    currentRunIdRef.current = runId;
    setBuffer(createRunOutputBuffer());
  }, []);

  const finish = useCallback((): void => {
    setBuffer((previousBuffer) => finishRunOutput(previousBuffer));
  }, []);

  const reset = useCallback((): void => {
    currentRunIdRef.current = null;
    setBuffer(createRunOutputBuffer());
  }, []);

  const lines = useMemo(() => visibleRunOutputLines(buffer), [buffer]);

  return {
    lines,
    trimmedLineCount: buffer.trimmedLineCount,
    currentRunIdRef,
    start,
    finish,
    reset,
  };
}
