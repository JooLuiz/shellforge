import { describe, expect, it } from "vitest";
import type { ActionStep, AppConfig } from "../../../../shared/types";
import type { ActionEditorDraft } from "../types";
import { validateActionEditorDraft } from "./actionEditorValidation";

const baseConfig = { actionRunner: {} } as unknown as AppConfig;

function logIssues(stepFields: Partial<ActionStep>): { fieldKey: string; message: string }[] {
  const draft: ActionEditorDraft = {
    actionName: "MyAction",
    actionConfig: {
      steps: [{ action: "log", message: "Found {{context.count}}", ...stepFields }],
    },
    customActionUi: { availableOnCLI: false, favorite: false, aliases: [] },
  } as ActionEditorDraft;

  return validateActionEditorDraft(draft, baseConfig).map(({ fieldKey, message }) => ({
    fieldKey: String(fieldKey),
    message,
  }));
}

describe("log step validation", () => {
  it("accepts a message with or without a level", () => {
    expect(logIssues({})).toEqual([]);
    expect(logIssues({ level: "debug" })).toEqual([]);
    expect(logIssues({ level: "error" })).toEqual([]);
  });

  it("requires a message", () => {
    for (const message of ["", "   ", undefined]) {
      expect(logIssues({ message })).toEqual([{ fieldKey: "message", message: "Message is required." }]);
    }
  });

  it("rejects a message that is not text", () => {
    for (const message of [5, null, { a: 1 }]) {
      expect(logIssues({ message })).toEqual([{ fieldKey: "message", message: "Message must be text." }]);
    }
  });

  it("rejects an unknown level", () => {
    expect(logIssues({ level: "trace" }).map((issue) => issue.fieldKey)).toEqual(["level"]);
    expect(logIssues({ level: "{{context.level}}" }).map((issue) => issue.fieldKey)).toEqual(["level"]);
  });
});
