import { describe, expect, it } from "vitest";
import type { ActionStep, AppConfig } from "../../../../shared/types";
import type { ActionEditorDraft } from "../types";
import { validateActionEditorDraft } from "./actionEditorValidation";

const baseConfig = { actionRunner: {} } as unknown as AppConfig;

function transformIssueKeys(stepFields: Partial<ActionStep>): string[] {
  const draft: ActionEditorDraft = {
    actionName: "MyAction",
    actionConfig: {
      steps: [{ action: "transform", expression: "context.items.length", storeAs: "count", ...stepFields }],
    },
    customActionUi: { availableOnCLI: false, favorite: false, aliases: [] },
  } as ActionEditorDraft;

  return validateActionEditorDraft(draft, baseConfig).map((issue) => issue.fieldKey);
}

describe("transform step validation", () => {
  it("accepts a complete step", () => {
    expect(transformIssueKeys({ timeoutMs: 500, secret: true })).toEqual([]);
  });

  it("requires an expression and storeAs", () => {
    expect(transformIssueKeys({ expression: "  " })).toEqual(["expression"]);
    expect(transformIssueKeys({ storeAs: "" })).toEqual(["storeAs"]);
  });

  it("rejects {{context.*}} and {{env.*}} templates in the expression", () => {
    expect(transformIssueKeys({ expression: "{{context.items}}.length" })).toEqual(["expression"]);
    expect(transformIssueKeys({ expression: "'{{ env.TOKEN }}'" })).toEqual(["expression"]);
    expect(transformIssueKeys({ expression: "'{{date.now}}'" })).toEqual(["expression"]);
  });

  it("checks the timeout range", () => {
    expect(transformIssueKeys({ timeoutMs: 0 })).toEqual(["timeoutMs"]);
    expect(transformIssueKeys({ timeoutMs: 10001 })).toEqual(["timeoutMs"]);
    expect(transformIssueKeys({ timeoutMs: 1.5 })).toEqual(["timeoutMs"]);
    expect(transformIssueKeys({ timeoutMs: 10000 })).toEqual([]);
  });
});
