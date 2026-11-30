import { useEffect, useId, useState } from "react";
import type {
  DraftFieldValidationKey,
  FlowValidationSeverity,
} from "../../utils/flowValidationUtils";
import { formatSecretEnvSummary } from "../../utils/secretEnvUtils";
import { BrowserProfileCombobox } from "./BrowserProfileCombobox";
import { SecretEnvEditor } from "./SecretEnvEditor";

interface ActionSettingsPanelProps {
  browserProfile: string;
  draftFieldValidationState: Partial<Record<DraftFieldValidationKey, FlowValidationSeverity>>;
  hasBrowserSteps: boolean;
  secretEnv: string[] | null;
  usedEnvNames: string[];
  updateBrowserProfile: (nextProfile: string) => void;
  updateSecretEnv: (nextEnvNames: string[] | null) => void;
}

/** Collapsible row for action-level settings; each control shows only when it applies. */
export function ActionSettingsPanel({
  browserProfile,
  draftFieldValidationState,
  hasBrowserSteps,
  secretEnv,
  usedEnvNames,
  updateBrowserProfile,
  updateSecretEnv,
}: ActionSettingsPanelProps): JSX.Element | null {
  const bodyId = useId();
  const [isExpanded, setIsExpanded] = useState(false);
  const showsMasking = usedEnvNames.length > 0 || secretEnv !== null;
  const hasError =
    (hasBrowserSteps && draftFieldValidationState.browserProfile === "error") ||
    (showsMasking && draftFieldValidationState.secretEnv === "error");

  useEffect(() => {
    if (hasError) {
      setIsExpanded(true);
    }
  }, [hasError]);

  if (!hasBrowserSteps && !showsMasking) {
    return null;
  }

  const summaryParts = [
    hasBrowserSteps ? `Profile: ${browserProfile || "none"}` : null,
    showsMasking ? `Masking: ${formatSecretEnvSummary(secretEnv)}` : null,
  ].filter((part): part is string => part !== null);

  return (
    <section className={hasError ? "action-settings action-settings--error" : "action-settings"}>
      <button
        type="button"
        className="action-settings-header"
        aria-expanded={isExpanded}
        aria-controls={bodyId}
        onClick={() => setIsExpanded((currentValue) => !currentValue)}
      >
        <span className="action-settings-chevron" aria-hidden="true">
          {isExpanded ? "▾" : "▸"}
        </span>
        <span className="action-settings-title">Action settings</span>
        <span className="action-settings-summary">{summaryParts.join(" · ")}</span>
      </button>

      {isExpanded ? (
        <div id={bodyId} className="action-settings-body">
          {hasBrowserSteps ? (
            <BrowserProfileCombobox
              validationSeverity={draftFieldValidationState.browserProfile}
              value={browserProfile}
              updateBrowserProfile={updateBrowserProfile}
            />
          ) : null}
          {showsMasking ? (
            <SecretEnvEditor
              secretEnv={secretEnv}
              usedEnvNames={usedEnvNames}
              validationSeverity={draftFieldValidationState.secretEnv}
              updateSecretEnv={updateSecretEnv}
            />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
