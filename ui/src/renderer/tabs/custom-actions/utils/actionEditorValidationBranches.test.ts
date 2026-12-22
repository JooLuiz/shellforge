import { describe, expect, it } from "vitest";
import type { ActionStep, AppConfig } from "../../../../shared/types";
import type { ActionEditorDraft } from "../types";
import { isInsideIfElseBranch, validateActionEditorDraft } from "./actionEditorValidation";

const config: AppConfig = {
  actionRunner: {
    childAction: { steps: [{ action: "getArguments", required: ["user", "token"] }] },
    noArgsAction: { steps: [{ action: "wait", ms: 10 }] },
  },
  ui: { predefinedCommands: {}, customActions: {} } as unknown as AppConfig["ui"],
};

function createDraft(steps: ActionStep[], actionName = "MyAction"): ActionEditorDraft {
  return {
    actionName,
    actionConfig: { steps },
    customActionUi: { availableOnCLI: false, favorite: false, aliases: [] },
  };
}

function issuesFor(steps: ActionStep[], actionName?: string) {
  return validateActionEditorDraft(createDraft(steps, actionName), config);
}

describe("isInsideIfElseBranch", () => {
  it("is false for a then lane whose parent is not an ifElse step", () => {
    const steps: ActionStep[] = [{ action: "custom", then: [{ action: "wait" }] }];

    expect(
      isInsideIfElseBranch(
        [
          { arrayKey: "steps", stepIndex: 0 },
          { arrayKey: "then", stepIndex: 0 },
        ],
        steps,
      ),
    ).toBe(false);
  });

  it("is true for a step nested deeper below an ifElse else lane", () => {
    const steps: ActionStep[] = [
      {
        action: "ifElse",
        else: [{ action: "tryCatch", try: [{ action: "wait" }] }],
      },
    ];

    expect(
      isInsideIfElseBranch(
        [
          { arrayKey: "steps", stepIndex: 0 },
          { arrayKey: "else", stepIndex: 0 },
          { arrayKey: "try", stepIndex: 0 },
        ],
        steps,
      ),
    ).toBe(true);
  });
});

describe("validateActionEditorDraft invokeAction args", () => {
  it("skips arg checks when the invoked name is empty or not a string", () => {
    expect(issuesFor([{ action: "invokeAction", name: "   " }], "Other")).toEqual([]);
    expect(issuesFor([{ action: "invokeAction", name: 7 }], "Other")).toEqual([]);
  });

  it("skips arg checks when the invoked action does not exist", () => {
    expect(issuesFor([{ action: "invokeAction", name: "missingAction" }])).toEqual([]);
  });

  it("requires every argument when args is not an object", () => {
    const issues = issuesFor([{ action: "invokeAction", name: "childAction", args: "user=me" }]);

    expect(issues.map((issue) => issue.fieldKey)).toEqual(["args.user", "args.token"]);
  });

  it("treats non-string and blank arg values as unfilled", () => {
    const issues = issuesFor([
      { action: "invokeAction", name: " childAction ", args: { user: 5, token: "abc" } },
    ]);

    expect(issues).toEqual([
      {
        stepPath: [{ arrayKey: "steps", stepIndex: 0 }],
        fieldKey: "args.user",
        message: 'invokeAction "childAction" requires arg "user" to be filled.',
      },
    ]);
  });

  it("accepts an action without required args", () => {
    expect(issuesFor([{ action: "invokeAction", name: "noArgsAction" }])).toEqual([]);
  });
});

describe("validateActionEditorDraft self invocation", () => {
  it("matches the trimmed draft name", () => {
    const issues = issuesFor([{ action: "invokeAction", name: "MyAction" }], "  MyAction  ");

    expect(issues.map((issue) => issue.fieldKey)).toEqual(["name"]);
  });

  it("does not flag invoking a different action", () => {
    expect(issuesFor([{ action: "invokeAction", name: "noArgsAction" }])).toEqual([]);
  });

  it("allows self invocation nested under an ifElse then lane", () => {
    const steps: ActionStep[] = [
      {
        action: "ifElse",
        left: "{{context.flag}}",
        operator: "exists",
        then: [{ action: "invokeAction", name: "MyAction" }],
        else: [],
      },
    ];

    expect(issuesFor(steps).filter((issue) => issue.fieldKey === "name")).toEqual([]);
  });
});

describe("validateActionEditorDraft object fields", () => {
  it("ignores object fields that are not records", () => {
    expect(
      issuesFor([{ action: "apiRequest", url: "https://example.com", headers: "Accept: json" }]),
    ).toEqual([]);
  });

  it("flags empty header keys and empty header values", () => {
    const issues = issuesFor([
      { action: "apiRequest", url: "https://example.com", headers: { " ": "x", Accept: " " } },
    ]);

    expect(issues.map((issue) => issue.message)).toEqual([
      "Headers: object entries must have a non-empty key.",
      'Headers: entry "Accept" must have a value or be removed.',
    ]);
  });

  it("does not flag non-string object values", () => {
    expect(
      issuesFor([{ action: "apiRequest", url: "https://example.com", headers: { Retry: 3 } }]),
    ).toEqual([]);
  });

  it("has no field definitions for unknown step types", () => {
    expect(issuesFor([{ action: "unknownStep", headers: { "": "" } }])).toEqual([]);
  });
});

describe("validateActionEditorDraft step routing", () => {
  it("validates transform steps", () => {
    expect(issuesFor([{ action: "transform" }]).map((issue) => issue.fieldKey)).toEqual([
      "expression",
      "storeAs",
    ]);
  });

  it("validates steps nested inside tryCatch lanes", () => {
    const issues = issuesFor([
      { action: "tryCatch", try: [], catch: [{ action: "transform", expression: "1" }] },
    ]);

    expect(issues).toEqual([
      {
        stepPath: [
          { arrayKey: "steps", stepIndex: 0 },
          { arrayKey: "catch", stepIndex: 0 },
        ],
        fieldKey: "storeAs",
        message: "Store as is required.",
      },
    ]);
  });

  it("returns no issues for an action without steps", () => {
    expect(
      validateActionEditorDraft(
        { actionName: "x", actionConfig: {}, customActionUi: { availableOnCLI: false, favorite: false, aliases: [] } },
        config,
      ),
    ).toEqual([]);
  });
});
