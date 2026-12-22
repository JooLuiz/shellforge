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
    customActionUi: { availableOnCLI: false, favorite: false, aliases: [] },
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

  it("accepts continueOnError with or without a valid storeFailuresAs", () => {
    expect(forEachIssueKeys({ continueOnError: true })).toEqual([]);
    expect(forEachIssueKeys({ continueOnError: true, storeFailuresAs: "failures" })).toEqual([]);
  });

  it("flags an invalid or reserved storeFailuresAs", () => {
    ["2nd", "a.b", "my-list", "", "errorMessage"].forEach((storeFailuresAs) => {
      expect(forEachIssueKeys({ continueOnError: true, storeFailuresAs })).toEqual(["storeFailuresAs"]);
    });
  });

  it("flags storeFailuresAs equal to this loop's item or index name", () => {
    ["item", "index"].forEach((storeFailuresAs) => {
      expect(forEachIssueKeys({ continueOnError: true, storeFailuresAs })).toEqual(["storeFailuresAs"]);
    });
    ["ticket", "ticketIndex"].forEach((storeFailuresAs) => {
      expect(forEachIssueKeys({ as: "ticket", continueOnError: true, storeFailuresAs })).toEqual([
        "storeFailuresAs",
      ]);
    });
    expect(forEachIssueKeys({ as: "ticket", continueOnError: true, storeFailuresAs: "item" })).toEqual([]);
  });

  it("flags storeFailuresAs when continueOnError is off", () => {
    expect(forEachIssueKeys({ storeFailuresAs: "failures" })).toEqual(["storeFailuresAs"]);
    expect(forEachIssueKeys({ continueOnError: false, storeFailuresAs: "failures" })).toEqual([
      "storeFailuresAs",
    ]);
  });

  it("accepts a list with a [] default, without a default, or as a JSON array", () => {
    ["{{context.items ?? []}}", " {{ context.items??[] }} ", "{{context.items}}"].forEach((list) => {
      expect(forEachIssueKeys({ list })).toEqual([]);
    });
    expect(forEachIssueKeys({ list: ["?? 'x'"] })).toEqual([]);
  });

  it("reports one list issue for a ?? problem the runner finds before the [] rule", () => {
    const listMessages = (list: unknown) => {
      const draft = {
        actionName: "MyAction",
        actionConfig: { steps: [{ action: "forEach", list, steps: [{ action: "wait", ms: 1 }] }] },
        customActionUi: { availableOnCLI: false, favorite: false, aliases: [] },
      } as unknown as ActionEditorDraft;
      return validateActionEditorDraft(draft, baseConfig).map((issue) => `${issue.fieldKey}: ${issue.message}`);
    };

    expect(listMessages(["{{context.x ?? bad}}"])).toEqual([expect.stringMatching(/^list: Invalid default/)]);
    expect(listMessages("{{context. ?? []}}")).toEqual([expect.stringMatching(/^list: Missing path/)]);
    expect(listMessages("{{context.x ?? bad}}")).toEqual([expect.stringMatching(/^list: Invalid default/)]);
    expect(listMessages("{{context.x ?? '{'}}")).toEqual([expect.stringMatching(/^list: Default values can't/)]);
    expect(listMessages("{{context.x ?? 'abc'}}")).toEqual(["list: List default must be [] (e.g. {{context.items ?? []}})."]);
  });
});
