import { describe, expect, it } from "vitest";
import type { ActionConfig, AppConfig } from "../../../../shared/types";
import type { ActionEditorDraft } from "../types";
import {
  buildDraftFieldValidationState,
  collectDraftValidationIssues,
} from "./draftValidationUtils";

function createDraft(actionName: string, actionConfig: Partial<ActionConfig> = {}): ActionEditorDraft {
  return {
    actionName,
    actionConfig: { steps: [], ...actionConfig },
    customActionUi: { availableOnCLI: true, favorite: false, aliases: [] },
  };
}

function createConfig(actionNames: string[] = []): AppConfig {
  return {
    actionRunner: Object.fromEntries(actionNames.map((name) => [name, { steps: [] }])),
    ui: { predefinedCommands: {}, customActions: {} } as unknown as AppConfig["ui"],
  };
}

function issueIds(draft: ActionEditorDraft, config: AppConfig, mode: "create" | "edit", original: string | null) {
  return collectDraftValidationIssues(draft, config, mode, original).map((issue) => issue.id);
}

describe("collectDraftValidationIssues", () => {
  it("returns no issues for a valid unique draft", () => {
    expect(issueIds(createDraft("fresh"), createConfig(["other"]), "create", null)).toEqual([]);
  });

  it("flags a whitespace-only action name and skips the duplicate check", () => {
    const issues = collectDraftValidationIssues(createDraft("   "), createConfig(["   "]), "create", null);

    expect(issues).toEqual([
      { id: "draft-empty-action-name", severity: "error", message: "Action name cannot be empty." },
    ]);
  });

  it("flags a duplicate name in create mode using the trimmed name", () => {
    const issues = collectDraftValidationIssues(createDraft("  deploy "), createConfig(["deploy"]), "create", null);

    expect(issues).toEqual([
      {
        id: "draft-duplicate-action-name",
        severity: "error",
        message: 'Action "deploy" already exists.',
      },
    ]);
  });

  it("allows keeping the original name in edit mode", () => {
    expect(issueIds(createDraft("deploy"), createConfig(["deploy"]), "edit", "deploy")).toEqual([]);
  });

  it("flags renaming onto another existing action in edit mode", () => {
    expect(issueIds(createDraft("deploy"), createConfig(["deploy", "build"]), "edit", "build")).toEqual([
      "draft-duplicate-action-name",
    ]);
  });

  it("flags a browser profile that looks like a path", () => {
    const issues = collectDraftValidationIssues(
      createDraft("demo", { browserProfile: "a\\b" }),
      createConfig(),
      "create",
      null,
    );

    expect(issues).toHaveLength(1);
    expect(issues[0].id).toBe("draft-invalid-browser-profile");
    expect(issues[0].message).toMatch(/^Invalid browser profile \(Action settings\): /);
  });

  it("ignores a valid or non-string browser profile", () => {
    expect(issueIds(createDraft("demo", { browserProfile: "work" }), createConfig(), "create", null)).toEqual([]);
    expect(issueIds(createDraft("demo", { browserProfile: 42 }), createConfig(), "create", null)).toEqual([]);
  });

  it("flags a secretEnv value that is not a list", () => {
    const issues = collectDraftValidationIssues(
      createDraft("demo", { secretEnv: "TOKEN" }),
      createConfig(),
      "create",
      null,
    );

    expect(issues).toEqual([
      {
        id: "draft-invalid-secret-env",
        severity: "error",
        message: "Invalid env masking list (Action settings): must be a list of env variable names",
      },
    ]);
  });

  it("flags duplicate secretEnv names ignoring case", () => {
    const issues = collectDraftValidationIssues(
      createDraft("demo", { secretEnv: ["TOKEN", "token"] }),
      createConfig(),
      "create",
      null,
    );

    expect(issues.map((issue) => issue.message)).toEqual([
      "Invalid env masking list (Action settings): env variable names must be unique",
    ]);
  });

  it("reports every problem in a fixed order", () => {
    expect(
      issueIds(
        createDraft("", { browserProfile: "..", secretEnv: [""] }),
        createConfig(),
        "create",
        null,
      ),
    ).toEqual(["draft-empty-action-name", "draft-invalid-browser-profile", "draft-invalid-secret-env"]);
  });
});

describe("buildDraftFieldValidationState", () => {
  function buildState(draft: ActionEditorDraft, config: AppConfig, showValidationFeedback = true) {
    return buildDraftFieldValidationState({
      showValidationFeedback,
      draft,
      config,
      editorMode: "create",
      editorOriginalActionName: null,
    });
  }

  it("returns no state while feedback is hidden even when the draft is invalid", () => {
    expect(buildState(createDraft("", { secretEnv: "x" }), createConfig(), false)).toEqual({});
  });

  it("maps each issue to its field", () => {
    expect(
      buildState(createDraft("dup", { browserProfile: "a/b", secretEnv: 1 }), createConfig(["dup"])),
    ).toEqual({ actionName: "error", browserProfile: "error", secretEnv: "error" });
  });

  it("marks only the secretEnv field for a bad masking list", () => {
    expect(buildState(createDraft("ok", { secretEnv: ["A", " "] }), createConfig())).toEqual({
      secretEnv: "error",
    });
  });

  it("returns an empty state for a valid draft", () => {
    expect(buildState(createDraft("ok"), createConfig())).toEqual({});
  });
});
