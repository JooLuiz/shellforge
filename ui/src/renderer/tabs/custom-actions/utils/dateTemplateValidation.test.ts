import { describe, expect, it } from "vitest";
import type { ActionStep, StepPath } from "../../../../shared/types";
import { DATE_TEMPLATE_KEYS, findDateTemplateIssue } from "./dateTemplateValidation";
import { isValidIfElseLeftOperand } from "./ifElseConditionUtils";
import { findTemplateDefaultIssue, validateTemplateDefaultFields } from "./templateDefaultValidation";

const PATH: StepPath = [{ arrayKey: "steps", stepIndex: 0 }];

describe("date template validation", () => {
  it("lists the runner's keys", () => {
    expect(DATE_TEMPLATE_KEYS).toEqual(["now", "localNow", "today", "time", "timestamp"]);
  });

  it.each([
    "{{date.now}}",
    "{{ date.localNow }}",
    "log {{date.today}} {{date.time}} {{date.timestamp}}",
    "{{context.date.foo}} {{env.date}}",
    "no templates",
  ])("accepts %s", (text) => {
    expect(findDateTemplateIssue(text)).toBeNull();
    expect(findTemplateDefaultIssue(text)).toBeNull();
  });

  it.each([
    ["{{date.week}}", /^Unknown date value in "\{\{date\.week\}\}": use now, localNow, today, time or timestamp\.$/],
    ["{{date.Now}}", /Unknown date value/],
    ["{{date.now.x}}", /Unknown date value/],
    ["{{date.today ?? 'x'}}", /^"\{\{date\.today \?\? 'x'\}\}": date values always exist; remove the \?\? default\.$/],
    ["{{date.today ?? nope}}", /date values always exist/],
  ])("flags %s", (text, message) => {
    expect(findDateTemplateIssue(text)).toMatch(message);
    expect(findTemplateDefaultIssue(text)).toMatch(message);
  });

  it("reports date issues per field, deep inside objects", () => {
    const step = {
      action: "apiRequest",
      url: "https://x.test",
      body: { items: [{ at: "{{date.yesterday}}" }] },
    } as unknown as ActionStep;

    expect(validateTemplateDefaultFields(step, PATH)).toEqual([
      { stepPath: PATH, fieldKey: "body", message: expect.stringMatching(/Unknown date value/) },
    ]);
  });

  it("allows a date placeholder as the ifElse compare value", () => {
    expect(isValidIfElseLeftOperand("{{date.today}}")).toBe(true);
    expect(isValidIfElseLeftOperand("day {{date.today}}")).toBe(false);
  });
});
