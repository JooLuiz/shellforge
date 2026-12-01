import type { EditorMode } from "../../types";
import type {
  DraftFieldValidationKey,
  FlowValidationSeverity,
} from "../../utils/flowValidationUtils";
import { ActionNameEditor } from "./ActionNameEditor";

interface ActionEditorToolbarProps {
  actionName: string;
  draftFieldValidationState: Partial<Record<DraftFieldValidationKey, FlowValidationSeverity>>;
  editorMode: Exclude<EditorMode, null>;
  isSettingsOpen: boolean;
  settingsHasError: boolean;
  settingsSummary: string;
  onToggleSettings: () => void;
  updateActionName: (nextActionName: string) => void;
}

function buildSettingsButtonClassName(isSettingsOpen: boolean, settingsHasError: boolean): string {
  return [
    "action-settings-button",
    isSettingsOpen ? "action-settings-button--active" : null,
    settingsHasError ? "action-settings-button--error" : null,
  ]
    .filter(Boolean)
    .join(" ");
}

export function ActionEditorToolbar({
  actionName,
  draftFieldValidationState,
  editorMode,
  isSettingsOpen,
  settingsHasError,
  settingsSummary,
  onToggleSettings,
  updateActionName,
}: ActionEditorToolbarProps): JSX.Element {
  const settingsTitle = isSettingsOpen ? "Close action settings" : "Open action settings";

  return (
    <div className="action-editor-toolbar">
      <ActionNameEditor
        editorMode={editorMode}
        validationSeverity={draftFieldValidationState.actionName}
        value={actionName}
        updateActionName={updateActionName}
      />
      <button
        type="button"
        className={buildSettingsButtonClassName(isSettingsOpen, settingsHasError)}
        aria-pressed={isSettingsOpen}
        title={settingsHasError ? `${settingsTitle} (has errors)` : settingsTitle}
        onClick={onToggleSettings}
      >
        <span aria-hidden="true">⚙</span>
        <span className="action-settings-button-label">Settings</span>
        {settingsSummary ? (
          <span className="action-settings-button-summary">{settingsSummary}</span>
        ) : null}
        {settingsHasError ? (
          <span className="action-settings-button-marker" aria-label="Action settings have errors">
            !
          </span>
        ) : null}
      </button>
    </div>
  );
}
