import { useId } from "react";
import type { FlowValidationSeverity } from "../../utils/flowValidationUtils";
import { getFieldBlockClassName } from "../../utils/flowValidationUtils";
import { filterUnlistedEnvNames } from "../../utils/secretEnvUtils";

interface SecretEnvEditorProps {
  /** null = mask every {{env.*}} value (no secretEnv key). */
  secretEnv: string[] | null;
  usedEnvNames: string[];
  validationSeverity?: FlowValidationSeverity;
  updateSecretEnv: (nextEnvNames: string[] | null) => void;
}

export function SecretEnvEditor({
  secretEnv,
  usedEnvNames,
  validationSeverity,
  updateSecretEnv,
}: SecretEnvEditorProps): JSX.Element {
  const checkboxId = useId();
  const masksAll = secretEnv === null;
  const envNames = secretEnv ?? [];
  const suggestedEnvNames = filterUnlistedEnvNames(usedEnvNames, envNames);

  const replaceEnvName = (entryIndex: number, nextEnvName: string): void => {
    const nextEnvNames = [...envNames];
    nextEnvNames[entryIndex] = nextEnvName;
    updateSecretEnv(nextEnvNames);
  };

  return (
    <div className={getFieldBlockClassName("secret-env-editor", validationSeverity)}>
      <span className="action-settings-label">Env masking in logs</span>
      <label className="secret-env-editor-toggle" htmlFor={checkboxId}>
        <input
          id={checkboxId}
          type="checkbox"
          checked={masksAll}
          onChange={(event) => updateSecretEnv(event.target.checked ? null : [])}
        />
        Mask all env values
      </label>

      {masksAll ? (
        <p className="action-settings-hint">
          Every {"{{env.*}}"} value is replaced with *** in logs.
        </p>
      ) : (
        <>
          <p className="action-settings-hint">
            Only the env variables listed here are masked. Names are case-insensitive (e.g.
            SF_TOKEN also matches {"{{env.sf_token}}"}). An empty list masks nothing.
          </p>
          <div className="list-editor">
            {envNames.map((envName, entryIndex) => (
              <div key={`secret-env-${entryIndex}`} className="list-editor-row">
                <input
                  value={envName}
                  placeholder="ENV_VARIABLE_NAME"
                  aria-label={`Masked env variable ${entryIndex + 1}`}
                  onChange={(event) => replaceEnvName(entryIndex, event.target.value)}
                />
                <button
                  type="button"
                  className="button button-red"
                  onClick={() =>
                    updateSecretEnv(envNames.filter((_entry, index) => index !== entryIndex))
                  }
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              className="button button-blue"
              onClick={() => updateSecretEnv([...envNames, ""])}
            >
              Add Item
            </button>
          </div>
          {suggestedEnvNames.length > 0 ? (
            <div className="secret-env-editor-suggestions">
              <span className="action-settings-hint">Used in this action:</span>
              {suggestedEnvNames.map((envName) => (
                <button
                  key={envName}
                  type="button"
                  className="secret-env-editor-chip"
                  onClick={() => updateSecretEnv([...envNames, envName])}
                >
                  + {envName}
                </button>
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
