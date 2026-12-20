import { describe, expect, it } from "vitest";
import type { ActionStep } from "../../../../shared/types";
import { validateIfElseStepFields } from "./ifElseStepValidation";

function issuesFor(fields: Record<string, unknown>): { fieldKey: string; message: string }[] {
  const step = { action: "ifElse", then: [], ...fields } as ActionStep;
  return validateIfElseStepFields(step, []).map(({ fieldKey, message }) => ({ fieldKey, message }));
}

describe("validateIfElseStepFields (single condition)", () => {
  it("accepts the new operators", () => {
    expect(issuesFor({ left: "{{context.a}}", operator: "neq", right: "1" })).toEqual([]);
    expect(issuesFor({ left: "{{context.a}}", operator: "contains", right: "x" })).toEqual([]);
    expect(issuesFor({ left: "{{context.a}}", operator: "in", right: ["x"] })).toEqual([]);
    expect(issuesFor({ left: "{{context.a}}", operator: "matches", right: "plan", flags: "i" })).toEqual([]);
  });

  it("allows any non-empty path for fileExists/dirExists and needs no right value", () => {
    expect(issuesFor({ left: "C:\\ws\\{{context.t}}", operator: "dirExists" })).toEqual([]);
    expect(issuesFor({ left: "./plan.md", operator: "fileExists" })).toEqual([]);
    expect(issuesFor({ left: " ", operator: "fileExists" })).toEqual([
      { fieldKey: "left", message: 'ifElse "Path" must not be empty.' },
    ]);
  });

  it("still requires a single placeholder for value operators", () => {
    expect(issuesFor({ left: "plain", operator: "contains", right: "x" })[0]?.fieldKey).toBe("left");
  });

  it("requires a right value unless the operator reads only left", () => {
    expect(issuesFor({ left: "{{context.a}}", operator: "contains", right: " " })[0]?.fieldKey).toBe("right");
    expect(issuesFor({ left: "{{context.a}}", operator: "eq", right: ["x"] })[0]?.fieldKey).toBe("right");
    expect(issuesFor({ left: "{{context.a}}", operator: "exists" })).toEqual([]);
    expect(issuesFor({ left: "{{context.a}}", operator: "in", right: [] })[0]?.fieldKey).toBe("right");
  });

  it("checks regex flags and static patterns", () => {
    expect(issuesFor({ left: "{{context.a}}", operator: "eq", right: "1", flags: "i" })[0]?.fieldKey).toBe("flags");
    expect(issuesFor({ left: "{{context.a}}", operator: "matches", right: "x", flags: "g" })[0]?.fieldKey).toBe("flags");
    expect(issuesFor({ left: "{{context.a}}", operator: "matches", right: "(" })[0]?.fieldKey).toBe("right");
    expect(issuesFor({ left: "{{context.a}}", operator: "matches", right: "{{context.p}}" })).toEqual([]);
    expect(
      issuesFor({ left: "{{context.a}}", operator: "matches", right: "^plan", flags: "{{context.reFlags}}" }),
    ).toEqual([]);
  });
});

describe("validateIfElseStepFields (combined condition)", () => {
  it("accepts a valid tree", () => {
    const condition = {
      and: [
        { left: "{{context.ws}}", operator: "dirExists" },
        { not: { left: "{{context.n}}", operator: "matches", right: "plan", flags: "i" } },
        { or: [{ left: "{{context.a}}", operator: "eq", right: "1" }] },
      ],
    };
    expect(issuesFor({ condition })).toEqual([]);
  });

  it("reports tree problems on the condition field with the node path", () => {
    const messages = (condition: unknown): string[] => issuesFor({ condition }).map((issue) => issue.message);

    expect(messages("x")).toEqual(["ifElse condition must be an object."]);
    expect(messages({ and: [] })).toEqual(['ifElse condition "and" must be a non-empty array of conditions.']);
    expect(messages({ and: [{ left: "{{context.a}}", operator: "exists", rigth: "x" }] })).toEqual([
      'ifElse condition.and.1 has unknown key "rigth".',
    ]);
    expect(messages({ or: [{ left: "{{context.a}}", operator: "exists" }], not: {} })[0]).toContain(
      'must have exactly one of "and", "or", "not"',
    );
    expect(messages({ not: { left: "{{context.a}}", operator: "eq" } })[0]).toContain(
      "condition.not: ifElse requires a value",
    );
    expect(issuesFor({ condition: { and: [{}] } }).every((issue) => issue.fieldKey === "condition")).toBe(true);
  });

  it("rejects mixing single and combined fields", () => {
    expect(issuesFor({ condition: { left: "{{context.a}}", operator: "exists" }, left: "{{context.a}}" })).toEqual([
      {
        fieldKey: "condition",
        message: 'ifElse uses either a combined condition or a single condition, not both (found "left").',
      },
    ]);
  });
});
