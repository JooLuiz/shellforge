import type { ActionEditorDraft } from "../types";
import type { DraftFieldValidationKey, FlowValidationSeverity } from "./flowValidationUtils";
import { formatSecretEnvSummary } from "./secretEnvUtils";

export interface ActionSettingsInput {
  browserProfile: string;
  draftFieldValidationState: Partial<Record<DraftFieldValidationKey, FlowValidationSeverity>>;
  hasBrowserSteps: boolean;
  secretEnv: string[] | null;
  usedEnvNames: string[];
}

export interface ActionSettingsState {
  showsBrowserProfile: boolean;
  showsMasking: boolean;
  hasAnySetting: boolean;
  hasError: boolean;
  /** Short text for the toolbar button; empty when no setting applies. */
  summary: string;
}

export function readBrowserProfileValue(editorDraft: ActionEditorDraft): string {
  const browserProfile = editorDraft.actionConfig.browserProfile;
  return typeof browserProfile === "string" ? browserProfile : "";
}

/** Which action-level settings apply to the draft, their summary, and whether any is invalid. */
export function getActionSettingsState(input: ActionSettingsInput): ActionSettingsState {
  const showsBrowserProfile = input.hasBrowserSteps;
  const showsMasking = input.usedEnvNames.length > 0 || input.secretEnv !== null;
  const hasError =
    (showsBrowserProfile && input.draftFieldValidationState.browserProfile === "error") ||
    (showsMasking && input.draftFieldValidationState.secretEnv === "error");

  const summary = [
    showsBrowserProfile ? `Profile: ${input.browserProfile || "none"}` : null,
    showsMasking ? `Masking: ${formatSecretEnvSummary(input.secretEnv)}` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(" · ");

  return {
    showsBrowserProfile,
    showsMasking,
    hasAnySetting: showsBrowserProfile || showsMasking,
    hasError,
    summary,
  };
}
