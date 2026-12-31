import { describe, expect, it } from "vitest";
import type { ActionStep } from "../../../../shared/types";
import {
  CONDITION_STEP_ACTIONS,
  applyForEachMode,
  applyIfElseMode,
  applyShellMode,
  getIfElseFlatFields,
  getIfElseMode,
  isLosslessSingleConversion,
  removeIfElseFlatFields,
} from "./stepModeUpdates";

const ifElse = (fields: Record<string, unknown>): ActionStep =>
  ({ action: "ifElse", then: [], else: [], ...fields }) as ActionStep;

describe("CONDITION_STEP_ACTIONS", () => {
  it("lists the steps that use the condition editor", () => {
    expect([...CONDITION_STEP_ACTIONS]).toEqual(["ifElse", "while"]);
  });
});

describe("applyIfElseMode", () => {
  it("wraps the single condition in an and group", () => {
    const next = applyIfElseMode(
      ifElse({ left: "{{context.n}}", operator: "matches", right: "plan", flags: "i" }),
      "combined",
    );

    expect(next.condition).toEqual({
      and: [{ left: "{{context.n}}", operator: "matches", right: "plan", flags: "i" }],
    });
    expect(next.left).toBeUndefined();
    expect(next.flags).toBeUndefined();
    expect(getIfElseMode(next)).toBe("combined");
  });

  it("starts an empty equals rule when there is no single condition", () => {
    expect(applyIfElseMode(ifElse({}), "combined").condition).toEqual({
      and: [{ left: "", operator: "eq", right: "" }],
    });
  });

  it("keeps the first rule of an and/or group when going back to single", () => {
    const next = applyIfElseMode(
      ifElse({
        condition: {
          or: [
            { and: [{ left: "{{context.a}}", operator: "exists" }] },
            { left: "{{context.b}}", operator: "eq", right: "1" },
          ],
        },
      }),
      "single",
    );

    expect(next.condition).toBeUndefined();
    expect(next).toMatchObject({ left: "{{context.a}}", operator: "exists" });
    expect(next.right).toBeUndefined();
  });

  it("resets to an equals rule when the tree starts with not", () => {
    const next = applyIfElseMode(
      ifElse({ condition: { not: { left: "{{context.a}}", operator: "exists" } } }),
      "single",
    );

    expect(next).toMatchObject({ left: "", operator: "eq", right: "" });
    expect(next.then).toEqual([]);
  });

  it("skips not branches and keeps the first plain rule", () => {
    const notRule = { not: { left: "{{context.a}}", operator: "exists" } };
    const ruleB = { left: "{{context.b}}", operator: "eq", right: "1" };

    expect(applyIfElseMode(ifElse({ condition: { and: [notRule, ruleB] } }), "single")).toMatchObject(ruleB);
    expect(applyIfElseMode(ifElse({ condition: { or: [{ and: [notRule] }, ruleB] } }), "single")).toMatchObject(
      ruleB,
    );
  });

  it("removes stray single-condition fields when going back to single", () => {
    const next = applyIfElseMode(
      ifElse({ condition: { and: [{ left: "{{context.a}}", operator: "exists" }] }, flags: "i", right: "x" }),
      "single",
    );

    expect(next).toMatchObject({ left: "{{context.a}}", operator: "exists" });
    expect(next.flags).toBeUndefined();
    expect(next.right).toBeUndefined();
    expect(next.condition).toBeUndefined();
  });

  it("does nothing when the step is already in the selected mode", () => {
    const single = ifElse({ left: "{{context.a}}", operator: "exists" });
    expect(applyIfElseMode(single, "single")).toEqual(single);
  });
});

describe("applyForEachMode / applyShellMode", () => {
  it("switches forEach between list and count", () => {
    expect(applyForEachMode({ action: "forEach", list: [1] }, "count")).toEqual({ action: "forEach", count: 1 });
    expect(applyForEachMode({ action: "forEach", count: 3 }, "list")).toEqual({ action: "forEach", list: [] });
  });

  it("switches shell between command and commands", () => {
    expect(applyShellMode({ action: "shell", command: "a" }, "commands")).toEqual({ action: "shell", commands: [] });
    expect(applyShellMode({ action: "shell", commands: ["a"] }, "command")).toEqual({ action: "shell", command: "" });
  });
});

describe("isLosslessSingleConversion", () => {
  const rule = { left: "{{context.a}}", operator: "exists" };

  it("is true for one rule, even inside single-item and/or groups", () => {
    expect(isLosslessSingleConversion(rule)).toBe(true);
    expect(isLosslessSingleConversion({ and: [rule] })).toBe(true);
    expect(isLosslessSingleConversion({ or: [{ and: [rule] }] })).toBe(true);
  });

  it("is false when rules would be dropped or a not would be lost", () => {
    expect(isLosslessSingleConversion({ or: [rule, rule] })).toBe(false);
    expect(isLosslessSingleConversion({ not: rule })).toBe(false);
    expect(isLosslessSingleConversion({ and: [{ not: rule }] })).toBe(false);
    expect(isLosslessSingleConversion("x")).toBe(false);
  });
});

describe("stray single-condition fields", () => {
  it("lists and removes left/operator/right/flags next to a condition", () => {
    const step = ifElse({ condition: { and: [] }, left: "{{context.a}}", flags: "i" });

    expect(getIfElseFlatFields(step)).toEqual(["left", "flags"]);
    const cleaned = removeIfElseFlatFields(step);
    expect(getIfElseFlatFields(cleaned)).toEqual([]);
    expect(cleaned.condition).toEqual({ and: [] });
  });
});
