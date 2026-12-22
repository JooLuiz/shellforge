import { describe, expect, it } from "vitest";
import type { ActionStep, AppConfig, StepPath } from "../../../../shared/types";
import type { ActionEditorDraft } from "../types";
import {
  buildFieldValidationSeverityMap,
  buildStepValidationSeverityMap,
  collectFlowValidationBannerItems,
  formatStepLabel,
  getFieldBlockClassName,
  hasBlockingEditorSaveIssues,
  lookupValidationSeverity,
} from "./flowValidationUtils";

const FIRST: StepPath = [{ arrayKey: "steps", stepIndex: 0 }];
const SECOND: StepPath = [{ arrayKey: "steps", stepIndex: 1 }];

const config: AppConfig = { actionRunner: { taken: { steps: [] } }, ui: { predefinedCommands: {}, customActions: {} } as unknown as AppConfig["ui"] };

function createDraft(actionName: string): ActionEditorDraft {
  return { actionName, actionConfig: { steps: [] }, customActionUi: { availableOnCLI: true, favorite: false, aliases: [] } };
}

function collectItems(overrides: Partial<Parameters<typeof collectFlowValidationBannerItems>[0]>) {
  return collectFlowValidationBannerItems({
    showValidationFeedback: true,
    rootSteps: [],
    contextWarnings: [],
    editorValidationIssues: [],
    draft: createDraft("valid"),
    config,
    editorMode: "create",
    editorOriginalActionName: null,
    saveErrorMessage: null,
    ...overrides,
  });
}

describe("formatStepLabel", () => {
  it("falls back to Step when the path does not resolve", () => {
    expect(formatStepLabel([], FIRST)).toBe("Step 1 · Step");
  });

  it("uses the raw array key for unknown lanes", () => {
    const steps: ActionStep[] = [{ action: "custom", extra: [{ action: "wait" }] }];

    expect(formatStepLabel(steps, [...FIRST, { arrayKey: "extra", stepIndex: 2 }])).toBe(
      "extra · step 3 · Step",
    );
  });

  it("labels else lanes inside ifElse", () => {
    const steps: ActionStep[] = [{ action: "ifElse", then: [], else: [{ action: "wait" }] }];

    expect(formatStepLabel(steps, [...FIRST, { arrayKey: "else", stepIndex: 0 }])).toBe(
      "Else lane · step 1 · Wait",
    );
  });
});

describe("buildStepValidationSeverityMap", () => {
  it("keeps the first warning per step and lets errors overwrite", () => {
    const map = buildStepValidationSeverityMap(
      true,
      [
        { stepPath: FIRST, fieldPath: "a", variableName: "x" },
        { stepPath: FIRST, fieldPath: "b", variableName: "y" },
        { stepPath: SECOND, fieldPath: "c", variableName: "z" },
      ],
      [{ stepPath: SECOND, fieldKey: "c", message: "bad" }],
    );

    expect(lookupValidationSeverity(map, FIRST)).toBe("warning");
    expect(lookupValidationSeverity(map, SECOND)).toBe("error");
    expect(lookupValidationSeverity(map, [{ arrayKey: "steps", stepIndex: 9 }])).toBeUndefined();
  });
});

describe("buildFieldValidationSeverityMap", () => {
  it("returns an empty map when no step is selected", () => {
    const map = buildFieldValidationSeverityMap({
      showValidationFeedback: true,
      selectedStepPath: null,
      contextWarnings: [{ stepPath: FIRST, fieldPath: "a", variableName: "x" }],
      editorValidationIssues: [{ stepPath: FIRST, fieldKey: "a", message: "bad" }],
    });

    expect(map.size).toBe(0);
  });

  it("ignores warnings and issues from other steps", () => {
    const map = buildFieldValidationSeverityMap({
      showValidationFeedback: true,
      selectedStepPath: FIRST,
      contextWarnings: [
        { stepPath: SECOND, fieldPath: "a", variableName: "x" },
        { stepPath: FIRST, fieldPath: "b", variableName: "y" },
      ],
      editorValidationIssues: [{ stepPath: SECOND, fieldKey: "c", message: "bad" }],
    });

    expect([...map.entries()]).toEqual([["b", "warning"]]);
  });

  it("does not downgrade an error to a warning", () => {
    const map = buildFieldValidationSeverityMap({
      showValidationFeedback: true,
      selectedStepPath: FIRST,
      contextWarnings: [],
      editorValidationIssues: [
        { stepPath: FIRST, fieldKey: "a", message: "one" },
        { stepPath: FIRST, fieldKey: "a", message: "two" },
      ],
    });

    expect(map.get("a")).toBe("error");
  });
});

describe("getFieldBlockClassName", () => {
  it("adds the error modifier", () => {
    expect(getFieldBlockClassName("x", "error")).toBe("x field-block--error");
  });
});

describe("collectFlowValidationBannerItems", () => {
  it("returns nothing when feedback is hidden and there is no save error", () => {
    expect(collectItems({ showValidationFeedback: false, draft: createDraft("") })).toEqual([]);
  });

  it("returns nothing for a clean draft with feedback shown", () => {
    expect(collectItems({})).toEqual([]);
  });

  it("orders draft issues, editor issues, warnings and the save error", () => {
    const rootSteps: ActionStep[] = [{ action: "wait" }, { action: "log" }];
    const items = collectItems({
      rootSteps,
      draft: createDraft("taken"),
      editorValidationIssues: [{ stepPath: SECOND, fieldKey: "message", message: "Message is required." }],
      contextWarnings: [{ stepPath: FIRST, fieldPath: "ms", variableName: "delay" }],
      saveErrorMessage: "Disk full.",
    });

    expect(items.map((item) => item.id)).toEqual([
      "draft-duplicate-action-name",
      "editor-issue-0-steps.1",
      "context-warning-0-steps.0-delay",
      "save-error-message",
    ]);
    expect(items[1]).toMatchObject({
      severity: "error",
      message: "Step 2 · Log — Message is required.",
      stepPath: SECOND,
    });
    expect(items[2]).toMatchObject({
      severity: "warning",
      message: 'Step 1 · Wait — field "ms" references missing variable "delay".',
    });
    expect(items[3]).toEqual({ id: "save-error-message", severity: "error", message: "Disk full." });
  });
});

describe("hasBlockingEditorSaveIssues", () => {
  const base = { config, editorMode: "edit" as const, editorOriginalActionName: "valid" };

  it("is false when the draft and steps are valid", () => {
    expect(hasBlockingEditorSaveIssues({ ...base, draft: createDraft("valid"), editorValidationIssues: [] })).toBe(false);
  });

  it("is true for draft issues alone", () => {
    expect(hasBlockingEditorSaveIssues({ ...base, draft: createDraft(" "), editorValidationIssues: [] })).toBe(true);
  });

  it("is true for editor issues alone", () => {
    expect(
      hasBlockingEditorSaveIssues({
        ...base,
        draft: createDraft("valid"),
        editorValidationIssues: [{ stepPath: FIRST, fieldKey: "a", message: "bad" }],
      }),
    ).toBe(true);
  });
});
