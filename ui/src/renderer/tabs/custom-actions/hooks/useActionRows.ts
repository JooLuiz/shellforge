import { useEffect, useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { AppConfig } from "../../../../shared/types";
import type { RowMetadataPatch } from "../types";
import { applyRowMetadataPatch, removeActionFromConfig } from "../utils/actionRowConfig";
import { useSerializedRowSaves } from "./useSerializedRowSaves";

interface UseActionRowsInput {
  config: AppConfig;
  onSave: (nextConfig: AppConfig) => Promise<void>;
}

interface UseActionRowsResult {
  actionNames: string[];
  aliasDraftByActionName: Record<string, string>;
  rowPendingByActionName: Record<string, boolean>;
  rowSaveErrorMessage: string | null;
  deleteAction: (actionName: string) => Promise<boolean>;
  saveRowMetadata: (
    actionName: string,
    metadataPatch: RowMetadataPatch,
  ) => Promise<boolean>;
  setAliasDraftByActionName: Dispatch<SetStateAction<Record<string, string>>>;
}

export function useActionRows({
  config,
  onSave,
}: UseActionRowsInput): UseActionRowsResult {
  const actionNames = useMemo(
    () => Object.keys(config.actionRunner).sort(),
    [config.actionRunner],
  );
  const [aliasDraftByActionName, setAliasDraftByActionName] = useState<
    Record<string, string>
  >({});
  const { rowPendingByActionName, rowSaveErrorMessage, runRowSave } =
    useSerializedRowSaves({ config, onSave });

  useEffect(() => {
    const nextAliasDraftByActionName = actionNames.reduce(
      (accumulator, actionName) => ({
        ...accumulator,
        [actionName]:
          config.ui.customActions[actionName]?.aliases[0] ?? actionName,
      }),
      {} as Record<string, string>,
    );
    setAliasDraftByActionName(nextAliasDraftByActionName);
  }, [actionNames, config.ui.customActions]);

  // Saves are queued (not rejected) while others run, so no edit is dropped.
  const saveRowMetadata = (
    actionName: string,
    metadataPatch: RowMetadataPatch,
  ): Promise<boolean> =>
    runRowSave(actionName, (latestConfig) =>
      applyRowMetadataPatch(latestConfig, actionName, metadataPatch),
    );

  const deleteAction = (actionName: string): Promise<boolean> =>
    runRowSave(actionName, (latestConfig) =>
      removeActionFromConfig(latestConfig, actionName),
    );

  return {
    actionNames,
    aliasDraftByActionName,
    rowPendingByActionName,
    rowSaveErrorMessage,
    deleteAction,
    saveRowMetadata,
    setAliasDraftByActionName,
  };
}
