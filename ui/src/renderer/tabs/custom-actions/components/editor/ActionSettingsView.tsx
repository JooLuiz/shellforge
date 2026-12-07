import { useActionEditorContext } from "../../context/ActionEditorContext";
import type { ActionSettingsState } from "../../utils/actionSettingsUtils";
import { readBrowserProfileValue } from "../../utils/actionSettingsUtils";
import { readSecretEnv } from "../../utils/secretEnvUtils";
import { BrowserProfileCombobox } from "./BrowserProfileCombobox";
import { SecretEnvEditor } from "./SecretEnvEditor";

interface ActionSettingsViewProps {
  settingsState: ActionSettingsState;
  onClose: () => void;
}

/** Action-level settings shown in the right-hand panel in place of Step Details. */
export function ActionSettingsView({
  settingsState,
  onClose,
}: ActionSettingsViewProps): JSX.Element {
  const { editor } = useActionEditorContext();
  const {
    draftFieldValidationState,
    editorDraft,
    updateBrowserProfile,
    updateSecretEnv,
    usedEnvNames,
  } = editor;

  if (!editorDraft) {
    throw new Error("ActionSettingsView requires an active editor draft");
  }

  return (
    <aside className="details-panel">
      <section className="step-details-section">
        <h4 className="details-panel-title step-details-title">Action Settings</h4>

        <div className="step-fields-scroll">
          {settingsState.hasAnySetting ? (
            <div className="action-settings-view">
              {settingsState.showsBrowserProfile ? (
                <BrowserProfileCombobox
                  validationSeverity={draftFieldValidationState.browserProfile}
                  value={readBrowserProfileValue(editorDraft)}
                  updateBrowserProfile={updateBrowserProfile}
                />
              ) : null}
              {settingsState.showsMasking ? (
                <SecretEnvEditor
                  secretEnv={readSecretEnv(editorDraft.actionConfig)}
                  usedEnvNames={usedEnvNames}
                  validationSeverity={draftFieldValidationState.secretEnv}
                  updateSecretEnv={updateSecretEnv}
                />
              ) : null}
            </div>
          ) : (
            <p className="status-text step-details-empty">
              No action settings apply to these steps. Add a browser step or use{" "}
              {"{{env.*}}"} in a step to configure them.
            </p>
          )}
        </div>

        <div className="step-details-footer">
          <button type="button" className="button button-blue" onClick={onClose}>
            Close settings
          </button>
        </div>
      </section>
    </aside>
  );
}
