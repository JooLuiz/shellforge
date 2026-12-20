import { describe, expect, it } from "vitest";
import type { ActionStep, StepPath } from "../../../../shared/types";
import { validateTransformStepFields } from "./transformStepValidation";

const STEP_PATH: StepPath = [{ arrayKey: "steps", stepIndex: 0 }];

function messagesFor(fields: Partial<ActionStep>): string[] {
  return validateTransformStepFields({ action: "transform", ...fields }, STEP_PATH).map(
    (issue) => `${issue.fieldKey}: ${issue.message}`,
  );
}

describe("validateTransformStepFields", () => {
  it("accepts a complete step without a timeout", () => {
    expect(messagesFor({ expression: "context.a + 1", storeAs: "b" })).toEqual([]);
  });

  it("treats non-string expression and storeAs as missing", () => {
    expect(messagesFor({ expression: 42, storeAs: ["x"] })).toEqual([
      "expression: Expression is required.",
      "storeAs: Store as is required.",
    ]);
  });

  it("rejects env templates with inner whitespace", () => {
    expect(messagesFor({ expression: "{{ env.TOKEN }}", storeAs: "t" })).toEqual([
      "expression: Expression cannot use {{...}} templates; read values directly, e.g. context.issues or new Date().",
    ]);
  });

  it("allows braces that are not context or env templates", () => {
    expect(messagesFor({ expression: "({ a: 1 })", storeAs: "o" })).toEqual([]);
  });

  it.each([1, 10000])("accepts timeout boundary %d", (timeoutMs) => {
    expect(messagesFor({ expression: "1", storeAs: "o", timeoutMs })).toEqual([]);
  });

  it.each([0, 10001, 1.5, "500", null])("rejects timeout %o", (timeoutMs) => {
    expect(messagesFor({ expression: "1", storeAs: "o", timeoutMs })).toEqual([
      "timeoutMs: Timeout must be a whole number from 1 to 10000 ms.",
    ]);
  });

  it("returns the step path on each issue", () => {
    const issues = validateTransformStepFields({ action: "transform" }, STEP_PATH);

    expect(issues.every((issue) => issue.stepPath === STEP_PATH)).toBe(true);
  });
});
