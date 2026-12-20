import type { AppConfig } from "../../../../shared/types";
import type { ActionEditorDraft } from "../types";
import { hasActionNameConflict } from "./actionNameConflict";
import { validateBrowserProfileKey } from "./browserProfileValidation";
import type { FlowValidationBannerItem, FlowValidationSeverity } from "./flowValidationUtils";
import { validateSecretEnv } from "./secretEnvUtils";

/** Action-level fields (outside the step list) that can carry a validation severity. */
export type DraftFieldValidationKey = "actionName" | "browserProfile" | "secretEnv";

const ISSUE_FIELD_KEYS: Record<string, DraftFieldValidationKey> = {
  "draft-empty-action-name": "actionName",
  "draft-duplicate-action-name": "actionName",
  "draft-invalid-browser-profile": "browserProfile",
  "draft-invalid-secret-env": "secretEnv",
};

export function collectDraftValidationIssues(
  draft: ActionEditorDraft,
  config: AppConfig,
  editorMode: "create" | "edit",
  editorOriginalActionName: string | null,
): FlowValidationBannerItem[] {
  const issues: FlowValidationBannerItem[] = [];
  const nextActionName = draft.actionName.trim();

  if (nextActionName.length === 0) {
    issues.push({
      id: "draft-empty-action-name",
      severity: "error",
      message: "Action name cannot be empty.",
    });
  }

  const browserProfileValue = draft.actionConfig.browserProfile;
  if (typeof browserProfileValue === "string") {
    const browserProfileValidationError = validateBrowserProfileKey(browserProfileValue);
    if (browserProfileValidationError) {
      issues.push({
        id: "draft-invalid-browser-profile",
        severity: "error",
        message: `Invalid browser profile (Action settings): ${browserProfileValidationError}`,
      });
    }
  }

  const secretEnvValidationError = validateSecretEnv(draft.actionConfig.secretEnv);
  if (secretEnvValidationError) {
    issues.push({
      id: "draft-invalid-secret-env",
      severity: "error",
      message: `Invalid env masking list (Action settings): ${secretEnvValidationError}`,
    });
  }

  if (
    nextActionName.length > 0 &&
    hasActionNameConflict({
      actionRunner: config.actionRunner,
      editorMode,
      editorOriginalActionName,
      nextActionName,
    })
  ) {
    issues.push({
      id: "draft-duplicate-action-name",
      severity: "error",
      message: `Action "${nextActionName}" already exists.`,
    });
  }

  return issues;
}

export function buildDraftFieldValidationState(input: {
  showValidationFeedback: boolean;
  draft: ActionEditorDraft;
  config: AppConfig;
  editorMode: "create" | "edit";
  editorOriginalActionName: string | null;
}): Partial<Record<DraftFieldValidationKey, FlowValidationSeverity>> {
  if (!input.showValidationFeedback) {
    return {};
  }

  const draftIssues = collectDraftValidationIssues(
    input.draft,
    input.config,
    input.editorMode,
    input.editorOriginalActionName,
  );

  const state: Partial<Record<DraftFieldValidationKey, FlowValidationSeverity>> = {};

  draftIssues.forEach((issue) => {
    const fieldKey = ISSUE_FIELD_KEYS[issue.id];
    if (fieldKey) {
      state[fieldKey] = "error";
    }
  });

  return state;
}
