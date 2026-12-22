import { useLayoutEffect, useRef } from "react";
import type { RunOutputLine } from "../utils/runOutputBuffer";

// Within this distance of the bottom, the panel keeps following new output.
const FOLLOW_THRESHOLD_PX = 24;

interface RunOutputPanelProps {
  isRunning: boolean;
  lines: RunOutputLine[];
  trimmedLineCount: number;
}

export function RunOutputPanel({ isRunning, lines, trimmedLineCount }: RunOutputPanelProps): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const followOutputRef = useRef(true);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (container && followOutputRef.current) {
      container.scrollTop = container.scrollHeight;
    }
  }, [lines]);

  const handleScroll = (): void => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    followOutputRef.current = distanceFromBottom <= FOLLOW_THRESHOLD_PX;
  };

  return (
    <div
      ref={containerRef}
      className="run-output"
      role="log"
      aria-label="Action output"
      aria-live="polite"
      onScroll={handleScroll}
    >
      {trimmedLineCount > 0 ? (
        <div className="run-output-note">{`${String(trimmedLineCount)} earlier lines not shown.`}</div>
      ) : null}
      {lines.length === 0 ? (
        <div className="run-output-note">{isRunning ? "Waiting for output..." : "No output."}</div>
      ) : (
        lines.map((line, index) => (
          <div
            key={trimmedLineCount + index}
            className={line.stream === "stderr" ? "run-output-line run-output-line-stderr" : "run-output-line"}
          >
            {line.text}
          </div>
        ))
      )}
    </div>
  );
}
