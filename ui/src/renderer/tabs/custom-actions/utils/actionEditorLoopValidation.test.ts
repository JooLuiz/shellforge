import { describe, expect, it } from "vitest";
import type { ActionEditorDraft, ActionStep, AppConfig } from "../../../../shared/types";
import { validateActionEditorDraft } from "./actionEditorValidation";

const CONFIG = { actionRunner: {}, ui: { predefinedCommands: {}, customActions: {} } } as unknown as AppConfig;

function issuesFor(steps: ActionStep[]): Array<{ fieldKey: string; message: string }> {
  const draft: ActionEditorDraft = {
    actionName: "MyAction",
    actionConfig: { steps },
    customActionUi: { availableOnCLI: true, favorite: false, aliases: [] },
  };
  return validateActionEditorDraft(draft, CONFIG).map(({ fieldKey, message }) => ({ fieldKey, message }));
}

function loop(steps: ActionStep[]): ActionStep {
  return { action: "while", left: "{{context.status ?? 'x'}}", operator: "neq", right: "done", steps };
}

describe("validateActionEditorDraft loop control", () => {
  it("flags break at the root", () => {
    expect(issuesFor([{ action: "break" }])).toEqual([
      expect.objectContaining({ fieldKey: "action", message: expect.stringMatching(/^"Break" must be inside/) }),
    ]);
  });

  it("accepts break/continue inside while, forEach and ifElse within a loop", () => {
    expect(issuesFor([loop([{ action: "break" }])])).toEqual([]);
    expect(issuesFor([{ action: "forEach", count: 2, steps: [{ action: "continue" }] }])).toEqual([]);
    expect(
      issuesFor([loop([{ ...loop([]), action: "ifElse", then: [{ action: "break" }], else: [] }])]),
    ).toEqual([]);
  });

  it("flags continue inside a forEachElement", () => {
    const issues = issuesFor([
      { action: "forEach", count: 1, steps: [{ action: "forEachElement", selector: ".x", steps: [{ action: "continue" }] }] },
    ]);
    expect(issues).toEqual([expect.objectContaining({ fieldKey: "action" })]);
  });

  it("validates while fields", () => {
    expect(issuesFor([{ ...loop([{ action: "break" }]), maxIterations: 0 }])).toEqual([
      { fieldKey: "maxIterations", message: "Max iterations must be a positive whole number." },
    ]);
  });
});
