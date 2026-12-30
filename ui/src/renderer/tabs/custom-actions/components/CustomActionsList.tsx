import type { Dispatch, SetStateAction } from "react";
import type { AppConfig } from "../../../../shared/types";
import type { RowMetadataPatch } from "../types";
import { type CustomActionGroup, UNGROUPED_GROUP_KEY } from "../utils/customActionGroups";
import { CustomActionGroupSection } from "./CustomActionGroupSection";
import { CustomActionRow } from "./CustomActionRow";

interface CustomActionsListProps {
  groups: CustomActionGroup[];
  /** False renders the rows flat, without section headers. */
  showGroupHeaders: boolean;
  groupNames: string[];
  isGroupExpanded: (groupKey: string) => boolean;
  onToggleGroup: (groupKey: string) => void;
  onExpandGroup: (groupKey: string) => void;
  aliasDraftByActionName: Record<string, string>;
  config: AppConfig;
  onEditAction: (actionName: string) => void;
  onRequestDeleteAction: (actionName: string) => void;
  onRunAction: (actionName: string) => void;
  rowPendingByActionName: Record<string, boolean>;
  saveRowMetadata: (actionName: string, metadataPatch: RowMetadataPatch) => Promise<boolean>;
  setAliasDraftByActionName: Dispatch<SetStateAction<Record<string, string>>>;
}

export function CustomActionsList({
  groups,
  showGroupHeaders,
  groupNames,
  isGroupExpanded,
  onToggleGroup,
  onExpandGroup,
  aliasDraftByActionName,
  config,
  onEditAction,
  onRequestDeleteAction,
  onRunAction,
  rowPendingByActionName,
  saveRowMetadata,
  setAliasDraftByActionName,
}: CustomActionsListProps): JSX.Element {
  const setAliasDraftForAction = (actionName: string, nextAliasDraft: string): void => {
    setAliasDraftByActionName((previousDraftByActionName) => ({
      ...previousDraftByActionName,
      [actionName]: nextAliasDraft,
    }));
  };

  const renderRow = (actionName: string): JSX.Element => (
    <CustomActionRow
      key={actionName}
      actionName={actionName}
      aliasDraftValue={aliasDraftByActionName[actionName]}
      customActionUi={config.ui.customActions[actionName]}
      groupNames={groupNames}
      isRowPending={rowPendingByActionName[actionName] ?? false}
      onEditAction={onEditAction}
      onRequestDeleteAction={onRequestDeleteAction}
      onRunAction={onRunAction}
      onSaveGroup={async (group) => {
        const didSave = await saveRowMetadata(actionName, { group });
        // Keep the moved row visible when its target group is collapsed.
        if (didSave) {
          onExpandGroup(group ?? UNGROUPED_GROUP_KEY);
        }
        return didSave;
      }}
      saveRowMetadata={saveRowMetadata}
      setAliasDraftForAction={setAliasDraftForAction}
    />
  );

  if (!showGroupHeaders) {
    return <>{groups.flatMap((group) => group.actionNames).map(renderRow)}</>;
  }

  return (
    <>
      {groups.map((group) => {
        const groupKey = group.groupName ?? UNGROUPED_GROUP_KEY;
        return (
          <CustomActionGroupSection
            key={groupKey}
            groupName={group.groupName}
            actionCount={group.actionNames.length}
            isExpanded={isGroupExpanded(groupKey)}
            onToggle={() => onToggleGroup(groupKey)}
          >
            {group.actionNames.map(renderRow)}
          </CustomActionGroupSection>
        );
      })}
    </>
  );
}
