import { describe, expect, it } from "vitest";
import type { ActionStep, StepPath } from "../../../../shared/types";
import { findTemplateDefaultIssue, validateTemplateDefaultFields } from "./templateDefaultValidation";

const PATH: StepPath = [{ arrayKey: "steps", stepIndex: 0 }];

describe("template default validation", () => {
  it.each([
    "{{context.x}}",
    "{{context.x ?? 'fallback'}}",
    '{{env.PORT ?? "8080"}}',
    "{{env.PORT ?? 8080}}",
    "{{context.flag ?? true}}",
    "{{context.items ?? []}}",
    "a {{context.x ?? ''}} b {{env.Y ?? -1.5}}",
    "{ not a template }",
  ])("accepts %s", (text) => {
    expect(findTemplateDefaultIssue(text)).toBeNull();
  });

  it.each([
    ["{{context.x ?? fallback}}", /Invalid default in "\{\{context\.x \?\? fallback\}\}"/],
    ["{{context.x ?? 'it's'}}", /Invalid default/],
    ["{{context. ?? 'x'}}", /Missing path before \?\?/],
    ["{{context.x ?? '{}'}}", /Default values can't contain "\{" or "\}": "\{\{context\.x \?\? '\{\}'\}\}"/],
    ['{{env.X ?? "a}b"}}', /can't contain "\{" or "\}"/],
    ["{{context.x ?? '{'}}", /can't contain "\{" or "\}"/],
  ])("flags %s", (text, message) => {
    expect(findTemplateDefaultIssue(text)).toMatch(message);
  });

  it("searches arrays and objects and reports the top-level field", () => {
    const step = {
      action: "apiRequest",
      url: "https://x.test",
      headers: { Authorization: "Bearer {{env.TOKEN ?? '{none}'}}" },
      params: { q: ["ok", "{{context.q ?? nope}}"] },
    } as ActionStep;

    const issues = validateTemplateDefaultFields(step, PATH);
    expect(issues.map((issue) => issue.fieldKey)).toEqual(["headers", "params"]);
    expect(issues[0].message).toMatch(/can't contain/);
    expect(issues[1].message).toMatch(/Invalid default/);
  });

  it("skips the transform expression and nested step arrays", () => {
    expect(
      validateTemplateDefaultFields(
        { action: "transform", expression: "'{{context.x ?? \"{}\"}}'", storeAs: "out" },
        PATH,
      ),
    ).toEqual([]);
    expect(
      validateTemplateDefaultFields(
        { action: "forEach", list: "{{context.items ?? 'x'}}", steps: [{ action: "log", message: "{{context.x ?? '{'}}" }] },
        PATH,
      ),
    ).toEqual([]);
  });

  it("checks the forEach list like the runner", () => {
    const listIssue = (list: unknown) =>
      validateTemplateDefaultFields({ action: "forEach", list, steps: [] } as ActionStep, PATH)[0] ?? null;

    expect(listIssue(["{{context.x ?? bad}}"])?.message).toMatch(/Invalid default/);
    expect(listIssue("{{context. ?? []}}")?.message).toMatch(/Missing path/);
    expect(listIssue("{{context.items ?? []}}")).toBeNull();
  });
});
