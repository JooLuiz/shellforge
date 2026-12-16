import { describe, expect, it } from "vitest";
import type { ActionStep, AppConfig } from "../../../../shared/types";
import type { ActionEditorDraft } from "../types";
import { validateActionEditorDraft } from "./actionEditorValidation";

const baseConfig = { actionRunner: {} } as unknown as AppConfig;

function forEachIssueKeys(stepFields: Partial<ActionStep>): string[] {
  const draft: ActionEditorDraft = {
    actionName: "MyAction",
    actionConfig: {
      steps: [{ action: "forEach", list: ["a"], steps: [{ action: "wait", ms: 1 }], ...stepFields }],
    },
    customActionUi: { availableOnCLI: false, aliases: [] },
  } as ActionEditorDraft;

  return validateActionEditorDraft(draft, baseConfig).map((issue) => issue.fieldKey);
}

describe("forEach step validation", () => {
  it("accepts a step without as or with a valid as", () => {
    expect(forEachIssueKeys({})).toEqual([]);
    expect(forEachIssueKeys({ as: "ticket" })).toEqual([]);
  });

  it("flags an invalid or reserved as", () => {
    ["2nd", "ticket.key", "my-ticket", "errorMessage"].forEach((asValue) => {
      expect(forEachIssueKeys({ as: asValue })).toEqual(["as"]);
    });
  });

  it("flags a list default other than []", () => {
    ["{{context.items ?? 'abc'}}", "{{env.ITEMS??0}}"].forEach((list) => {
      expect(forEachIssueKeys({ list })).toEqual(["list"]);
    });
  });

  it("accepts a list with a [] default, without a default, or as a JSON array", () => {
    ["{{context.items ?? []}}", " {{ context.items??[] }} ", "{{context.items}}"].forEach((list) => {
      expect(forEachIssueKeys({ list })).toEqual([]);
    });
    expect(forEachIssueKeys({ list: ["?? 'x'"] })).toEqual([]);
  });
});
