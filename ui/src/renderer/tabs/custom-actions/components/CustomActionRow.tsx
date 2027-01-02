import type { CustomActionUiConfig } from "../../../../shared/types";
import { isWindowsRenderer } from "../../../hooks/appPlatform";
import type { RowMetadataPatch } from "../types";
import { ActionGroupField } from "./ActionGroupField";
import { FavoriteToggle } from "./FavoriteToggle";

function normalizeAliasValue(aliasCandidate: string, actionName: string): string {
  const normalizedAliasCandidate = aliasCandidate.trim();
  return normalizedAliasCandidate.length > 0 ? normalizedAliasCandidate : actionName;
}

interface CustomActionRowProps {
  actionName: string;
  aliasDraftValue: string | undefined;
  customActionUi: CustomActionUiConfig | undefined;
  groupNames: string[];
  isRowPending: boolean;
  onEditAction: (actionName: string) => void;
  onRequestDeleteAction: (actionName: string) => void;
  onRunAction: (actionName: string) => void;
  onSaveGroup: (group: string | null) => Promise<boolean>;
  saveRowMetadata: (actionName: string, metadataPatch: RowMetadataPatch) => Promise<boolean>;
  setAliasDraftForAction: (actionName: string, nextAliasDraft: string) => void;
}

export function CustomActionRow({
  actionName,
  aliasDraftValue: aliasDraftCandidate,
  customActionUi,
  groupNames,
  isRowPending,
  onEditAction,
  onRequestDeleteAction,
  onRunAction,
  onSaveGroup,
  saveRowMetadata,
  setAliasDraftForAction,
}: CustomActionRowProps): JSX.Element {
  const primaryAlias = customActionUi?.aliases[0] ?? actionName;
  const normalizedPrimaryAlias = normalizeAliasValue(primaryAlias, actionName);
  const aliasDraftValue = aliasDraftCandidate ?? primaryAlias;
  const isCanonicalAlias = aliasDraftValue.trim() === actionName;
  // The CLI toggle and alias belong to the Windows-only CLI integration; saved values stay as they are.
  const showCliControls = isWindowsRenderer();
  return (
    <article className="list-row">
      <div className="list-row-main custom-row-main">
        <div className="row-left custom-row-left">
          <div className="custom-row-title">
            <h3 className="list-row-title">{actionName}</h3>
            <FavoriteToggle
              isFavorite={customActionUi?.favorite ?? false}
              disabled={isRowPending}
              onToggle={() =>
                void saveRowMetadata(actionName, {
                  favorite: !(customActionUi?.favorite ?? false),
                })
              }
            />
          </div>
          <div className="row-actions">
            <button
              type="button"
              className="button button-blue"
              disabled={isRowPending}
              onClick={() => onEditAction(actionName)}
            >
              Edit
            </button>
            <button
              type="button"
              className="button button-red"
              disabled={isRowPending}
              onClick={() => onRequestDeleteAction(actionName)}
            >
              Delete
            </button>
          </div>
        </div>
        <div className="row-right custom-row-right">
          {showCliControls ? (
            <div className="row-right-top custom-row-right-top">
              <span className="label-caption">Available on CLI</span>
              <label className="toggle" aria-label={`Toggle CLI availability for ${actionName}`}>
                <input
                  type="checkbox"
                  checked={customActionUi?.availableOnCLI ?? false}
                  disabled={isRowPending}
                  onChange={(event) =>
                    void saveRowMetadata(actionName, {
                      availableOnCLI: event.target.checked,
                    })
                  }
                />
                <span className="slider" />
              </label>
            </div>
          ) : null}
          <div className="row-right-bottom custom-row-right-bottom">
            <button
              type="button"
              className="button button-green"
              disabled={isRowPending}
              onClick={() => onRunAction(actionName)}
            >
              Run Now
            </button>
            {showCliControls ? (
              <label className="field-block inline-alias-field">
                <span className="label-caption">Command alias</span>
                <input
                  className={isCanonicalAlias ? "alias-input is-placeholder" : "alias-input"}
                  disabled={isRowPending}
                  value={isCanonicalAlias ? "" : aliasDraftValue}
                  placeholder={actionName}
                  onChange={(event) => setAliasDraftForAction(actionName, event.target.value)}
                  onBlur={(event) => {
                    void (async () => {
                      const normalizedAliasDraft = normalizeAliasValue(
                        event.currentTarget.value,
                        actionName,
                      );
                      if (normalizedAliasDraft === normalizedPrimaryAlias) {
                        setAliasDraftForAction(actionName, normalizedPrimaryAlias);
                        return;
                      }

                      const didSaveAlias = await saveRowMetadata(actionName, {
                        primaryAlias: normalizedAliasDraft,
                      });
                      if (didSaveAlias) {
                        setAliasDraftForAction(actionName, normalizedAliasDraft);
                      }
                    })();
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.currentTarget.blur();
                      return;
                    }

                    if (event.key === "Escape") {
                      setAliasDraftForAction(actionName, normalizedPrimaryAlias);
                      event.currentTarget.blur();
                    }
                  }}
                />
              </label>
            ) : null}
            <ActionGroupField
              actionName={actionName}
              savedGroup={customActionUi?.group ?? ""}
              groupNames={groupNames}
              disabled={isRowPending}
              onSaveGroup={onSaveGroup}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
