import { describe, expect, it } from "vitest";
import type { ActionStep, StepPath } from "../../../../shared/types";
import { isInsideLoop, validateLoopControlStep } from "./loopControlValidation";

const BREAK: ActionStep = { action: "break" };

function path(...segments: Array<[string, number]>): StepPath {
  return segments.map(([arrayKey, stepIndex]) => ({ arrayKey, stepIndex }));
}

describe("isInsideLoop", () => {
  it("is false at the root and inside a root-level ifElse", () => {
    const steps: ActionStep[] = [BREAK, { action: "ifElse", then: [BREAK] }];
    expect(isInsideLoop(path(["steps", 0]), steps)).toBe(false);
    expect(isInsideLoop(path(["steps", 1], ["then", 0]), steps)).toBe(false);
  });

  it("is true directly inside while and forEach steps", () => {
    const steps: ActionStep[] = [
      { action: "while", steps: [BREAK] },
      { action: "forEach", count: 1, steps: [BREAK] },
    ];
    expect(isInsideLoop(path(["steps", 0], ["steps", 0]), steps)).toBe(true);
    expect(isInsideLoop(path(["steps", 1], ["steps", 0]), steps)).toBe(true);
  });

  it("is true inside ifElse / tryCatch within a loop", () => {
    const steps: ActionStep[] = [
      {
        action: "while",
        steps: [
          { action: "ifElse", then: [BREAK] },
          { action: "tryCatch", try: [], finally: [BREAK] },
        ],
      },
    ];
    expect(isInsideLoop(path(["steps", 0], ["steps", 0], ["then", 0]), steps)).toBe(true);
    expect(isInsideLoop(path(["steps", 0], ["steps", 1], ["finally", 0]), steps)).toBe(true);
  });

  it("is false inside a forEachElement within a loop", () => {
    const steps: ActionStep[] = [
      { action: "forEach", count: 1, steps: [{ action: "forEachElement", selector: ".x", steps: [BREAK] }] },
    ];
    expect(isInsideLoop(path(["steps", 0], ["steps", 0], ["steps", 0]), steps)).toBe(false);
  });
});

describe("validateLoopControlStep", () => {
  it("ignores other steps and break/continue inside a loop", () => {
    const steps: ActionStep[] = [{ action: "log", message: "x" }, { action: "while", steps: [BREAK] }];
    expect(validateLoopControlStep(steps[0], path(["steps", 0]), steps)).toEqual([]);
    expect(validateLoopControlStep(BREAK, path(["steps", 1], ["steps", 0]), steps)).toEqual([]);
  });

  it("flags break and continue outside a loop on the action field", () => {
    const steps: ActionStep[] = [BREAK, { action: "continue" }];
    expect(validateLoopControlStep(BREAK, path(["steps", 0]), steps)).toEqual([
      {
        stepPath: path(["steps", 0]),
        fieldKey: "action",
        message: '"Break" must be inside a While or For Each loop (it can be inside If Else or Try Catch within the loop).',
      },
    ]);
    expect(validateLoopControlStep(steps[1], path(["steps", 1]), steps)[0].message).toMatch(/^"Continue" must be inside/);
  });
});
