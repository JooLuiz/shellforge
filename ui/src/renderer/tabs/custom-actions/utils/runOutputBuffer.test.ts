import { describe, expect, it } from "vitest";
import {
  appendRunOutput,
  createRunOutputBuffer,
  finishRunOutput,
  MAX_RUN_OUTPUT_LINES,
  MAX_RUN_OUTPUT_PARTIAL_LENGTH,
  visibleRunOutputLines,
} from "./runOutputBuffer";

describe("runOutputBuffer", () => {
  it("splits lines per stream and keeps unfinished lines as partials", () => {
    let buffer = appendRunOutput(createRunOutputBuffer(), [
      { stream: "stdout", text: "one\ntw" },
      { stream: "stderr", text: "err\n" },
      { stream: "stdout", text: "o\n\nthree" },
    ]);

    expect(buffer.lines).toEqual([
      { stream: "stdout", text: "one" },
      { stream: "stderr", text: "err" },
      { stream: "stdout", text: "two" },
      { stream: "stdout", text: "" },
    ]);
    expect(visibleRunOutputLines(buffer)).toEqual([...buffer.lines, { stream: "stdout", text: "three" }]);

    buffer = finishRunOutput(buffer);
    expect(buffer.lines[buffer.lines.length - 1]).toEqual({ stream: "stdout", text: "three" });
    expect(buffer.partial).toEqual({ stdout: "", stderr: "" });
    expect(visibleRunOutputLines(buffer)).toBe(buffer.lines);
  });

  it("treats CRLF, LF and a bare CR as line ends, also across chunks", () => {
    let buffer = appendRunOutput(createRunOutputBuffer(), [{ stream: "stdout", text: "a\r" }]);
    expect(buffer.lines).toEqual([]);
    expect(visibleRunOutputLines(buffer)).toEqual([{ stream: "stdout", text: "a" }]);

    buffer = appendRunOutput(buffer, [{ stream: "stdout", text: "\nb\rc\r\n" }]);
    expect(buffer.lines.map((line) => line.text)).toEqual(["a", "b", "c"]);

    buffer = appendRunOutput(buffer, [{ stream: "stderr", text: "50%\r" }]);
    buffer = finishRunOutput(buffer);
    expect(buffer.lines[buffer.lines.length - 1]).toEqual({ stream: "stderr", text: "50%" });
  });

  it("cuts a partial that grows past the length limit", () => {
    const longText = "x".repeat(MAX_RUN_OUTPUT_PARTIAL_LENGTH * 2 + 5);
    const buffer = appendRunOutput(createRunOutputBuffer(), [{ stream: "stdout", text: longText }]);

    expect(buffer.lines).toHaveLength(2);
    expect(buffer.lines[0].text).toHaveLength(MAX_RUN_OUTPUT_PARTIAL_LENGTH);
    expect(buffer.partial.stdout).toBe("xxxxx");
  });

  it("keeps only the last lines and counts the trimmed ones", () => {
    const text = Array.from({ length: MAX_RUN_OUTPUT_LINES + 3 }, (_, index) => `l${index}\n`).join("");
    let buffer = appendRunOutput(createRunOutputBuffer(), [{ stream: "stdout", text }]);

    expect(buffer.lines).toHaveLength(MAX_RUN_OUTPUT_LINES);
    expect(buffer.trimmedLineCount).toBe(3);
    expect(buffer.lines[0].text).toBe("l3");

    buffer = finishRunOutput(appendRunOutput(buffer, [{ stream: "stderr", text: "end" }]));
    expect(buffer.trimmedLineCount).toBe(4);
    expect(buffer.lines[buffer.lines.length - 1]).toEqual({ stream: "stderr", text: "end" });
  });
});
