import type { AppConfig } from "../../../../shared/types";
import type { RowMetadataPatch } from "../types";

function resolveNextPrimaryAlias(
  actionName: string,
  primaryAlias: string | undefined,
): string | undefined {
  if (primaryAlias === undefined) {
    return undefined;
  }
  const trimmedAlias = primaryAlias.trim();
  return trimmedAlias.length > 0 ? trimmedAlias : actionName;
}

/**
 * Applies a row edit (CLI availability, favorite, primary alias) to one action's
 * UI entry. Returns null when the action has no UI entry (for example, it was deleted).
 */
export function applyRowMetadataPatch(
  config: AppConfig,
  actionName: string,
  metadataPatch: RowMetadataPatch,
): AppConfig | null {
  const currentCustomActionUi = config.ui.customActions[actionName];
  if (!currentCustomActionUi) {
    return null;
  }

  const nextPrimaryAlias = resolveNextPrimaryAlias(actionName, metadataPatch.primaryAlias);
  const nextAliases = nextPrimaryAlias
    ? [
        nextPrimaryAlias,
        ...currentCustomActionUi.aliases.filter((alias) => alias !== nextPrimaryAlias),
      ]
    : currentCustomActionUi.aliases;

  return {
    ...config,
    ui: {
      ...config.ui,
      customActions: {
        ...config.ui.customActions,
        [actionName]: {
          ...currentCustomActionUi,
          availableOnCLI: metadataPatch.availableOnCLI ?? currentCustomActionUi.availableOnCLI,
          favorite: metadataPatch.favorite ?? currentCustomActionUi.favorite,
          aliases: nextAliases,
        },
      },
    },
  };
}

/** Removes an action and its UI entry. */
export function removeActionFromConfig(config: AppConfig, actionName: string): AppConfig {
  const nextActionRunner = { ...config.actionRunner };
  const nextCustomActions = { ...config.ui.customActions };
  delete nextActionRunner[actionName];
  delete nextCustomActions[actionName];
  return {
    ...config,
    actionRunner: nextActionRunner,
    ui: {
      ...config.ui,
      customActions: nextCustomActions,
    },
  };
}
