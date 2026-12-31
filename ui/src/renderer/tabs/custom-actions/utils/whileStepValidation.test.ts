import { describe, expect, it } from "vitest";
import type { StepPath } from "../../../../shared/types";
import { validateWhileStepFields } from "./whileStepValidation";

const PATH: StepPath = [{ arrayKey: "steps", stepIndex: 0 }];
const VALID = { action: "while", left: "{{context.status}}", operator: "neq", right: "done", steps: [] };

describe("validateWhileStepFields", () => {
  it("returns no issues for a valid step", () => {
    expect(validateWhileStepFields(VALID, PATH)).toEqual([]);
    expect(validateWhileStepFields({ ...VALID, maxIterations: 10, as: "attempt" }, PATH)).toEqual([]);
  });

  it("remaps single-condition issues to while", () => {
    const issues = validateWhileStepFields({ ...VALID, right: "" }, PATH);
    expect(issues).toHaveLength(1);
    expect(issues[0].fieldKey).toBe("right");
    expect(issues[0].message.startsWith("while requires a value")).toBe(true);
  });

  it("remaps the combined-and-flat conflict to while", () => {
    const issues = validateWhileStepFields({ ...VALID, condition: { and: [] } }, PATH);
    expect(issues[0].message).toMatch(/^while uses either a combined condition or a single condition/);
  });

  it("flags an invalid Index name", () => {
    const issues = validateWhileStepFields({ ...VALID, as: "1x" }, PATH);
    expect(issues).toEqual([
      { stepPath: PATH, fieldKey: "as", message: "Index name must use only letters, digits and _, and cannot start with a digit." },
    ]);
  });

  it("flags a maxIterations that is not a positive whole number", () => {
    [0, 1.5, "5", -2].forEach((maxIterations) => {
      expect(validateWhileStepFields({ ...VALID, maxIterations }, PATH)).toEqual([
        { stepPath: PATH, fieldKey: "maxIterations", message: "Max iterations must be a positive whole number." },
      ]);
    });
  });
});
