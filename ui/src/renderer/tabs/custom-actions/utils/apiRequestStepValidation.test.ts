import { describe, expect, it } from "vitest";
import type { ActionStep, AppConfig } from "../../../../shared/types";
import type { ActionEditorDraft } from "../types";
import { validateActionEditorDraft } from "./actionEditorValidation";

const baseConfig = { actionRunner: {} } as unknown as AppConfig;

function validateApiRequestStep(stepFields: Partial<ActionStep>) {
  const draft: ActionEditorDraft = {
    actionName: "MyAction",
    actionConfig: {
      steps: [{ action: "apiRequest", url: "https://api.example.com/token", ...stepFields }],
    },
    customActionUi: { availableOnCLI: false, favorite: false, aliases: [] },
  } as ActionEditorDraft;

  return validateActionEditorDraft(draft, baseConfig);
}

function hasSecretPathsIssue(stepFields: Partial<ActionStep>) {
  return validateApiRequestStep(stepFields).some((issue) => issue.fieldKey === "secretPaths");
}

describe("apiRequest step validation", () => {
  it("accepts secretPaths with secret: true", () => {
    expect(hasSecretPathsIssue({ secret: true, secretPaths: ["access_token"] })).toBe(false);
  });

  it("accepts an empty secretPaths list without secret", () => {
    expect(hasSecretPathsIssue({ secretPaths: [] })).toBe(false);
  });

  it("rejects secretPaths without secret: true", () => {
    expect(hasSecretPathsIssue({ secretPaths: ["access_token"] })).toBe(true);
  });

  it("rejects empty path entries", () => {
    expect(hasSecretPathsIssue({ secret: true, secretPaths: ["access_token", " "] })).toBe(true);
  });

  it("rejects a non-array value", () => {
    expect(hasSecretPathsIssue({ secret: true, secretPaths: "access_token" })).toBe(true);
  });

  it("accepts an empty form field value (sent as field=) but not an empty name", () => {
    const formIssues = (form: Record<string, unknown>) =>
      validateApiRequestStep({ method: "POST", form }).filter((issue) => issue.fieldKey === "form");

    expect(formIssues({ grant_type: "refresh_token", scope: "" })).toEqual([]);
    expect(formIssues({ " ": "x" })).toHaveLength(1);
  });
});
