import { useEffect, useMemo } from "react";
import type { AppConfig } from "../../shared/types";
import { useAppCommandBridge } from "../context/AppCommandBridge";
import { useTranslation } from "../i18n";
import { DeleteConfirmModal } from "../components/DeleteConfirmModal";
import { useDeleteConfirmModal } from "../hooks/useDeleteConfirmModal";
import { ActionEditorModal } from "./custom-actions/components/ActionEditorModal";
import { CustomActionsList } from "./custom-actions/components/CustomActionsList";
import { RunActionModal } from "./custom-actions/components/RunActionModal";
import { ActionEditorProvider } from "./custom-actions/context/ActionEditorContext";
import { useActionEditor } from "./custom-actions/hooks/useActionEditor";
import { useActionRows } from "./custom-actions/hooks/useActionRows";
import { useCollapsedActionGroups } from "./custom-actions/hooks/useCollapsedActionGroups";
import { useRunActionModal } from "./custom-actions/hooks/useRunActionModal";
import {
  type CustomActionCliFilter,
  filterCustomActionNamesByCli,
} from "./custom-actions/utils/customActionCliFilter";
import {
  UNGROUPED_GROUP_KEY,
  groupCustomActionNames,
  listGroupNames,
} from "./custom-actions/utils/customActionGroups";
import { filterCustomActionNames } from "./custom-actions/utils/customActionSearch";

interface Props {
  config: AppConfig;
  onSave: (nextConfig: AppConfig) => Promise<void>;
  searchQuery: string;
  cliFilter: CustomActionCliFilter;
  onCliFilterChange: (nextFilter: CustomActionCliFilter) => void;
}

export function CustomActionsTab({
  config,
  onSave,
  searchQuery,
  cliFilter,
  onCliFilterChange,
}: Props): JSX.Element {
  const { t } = useTranslation();
  const { registerCustomActionCreate } = useAppCommandBridge();
  const rows = useActionRows({ config, onSave });
  const editor = useActionEditor({ config, onSave });
  const runModal = useRunActionModal();
  const deleteModal = useDeleteConfirmModal({ deleteItem: rows.deleteAction });

  // Every action's group, not only the visible ones, so headers do not flicker while searching.
  const groupNames = useMemo(
    () => listGroupNames(config.ui.customActions),
    [config.ui.customActions],
  );
  const showGroupHeaders = groupNames.length > 0;
  const knownGroupKeys = useMemo(() => [...groupNames, UNGROUPED_GROUP_KEY], [groupNames]);
  const collapsedGroups = useCollapsedActionGroups(knownGroupKeys);
  const { expand: expandGroup } = collapsedGroups;

  const { openCreateEditor } = editor;
  useEffect(() => {
    // New actions start ungrouped and off the CLI, so show every action and expand
    // "Ungrouped" to keep the new row visible.
    return registerCustomActionCreate(() => {
      expandGroup(UNGROUPED_GROUP_KEY);
      onCliFilterChange("all");
      openCreateEditor();
    });
  }, [expandGroup, onCliFilterChange, openCreateEditor, registerCustomActionCreate]);

  const groups = useMemo(
    () =>
      groupCustomActionNames(
        filterCustomActionNames(
          filterCustomActionNamesByCli(rows.actionNames, config.ui.customActions, cliFilter),
          config,
          searchQuery,
        ),
        config.ui.customActions,
      ),
    [rows.actionNames, config, searchQuery, cliFilter],
  );
  const visibleCount = groups.reduce((total, group) => total + group.actionNames.length, 0);
  // A search shows every match without changing the saved collapse state.
  const isSearchActive = searchQuery.trim().length > 0;
  const isGroupExpanded = (groupKey: string): boolean =>
    isSearchActive || !collapsedGroups.isCollapsed(groupKey);

  const configuredActionNames = useMemo(() => {
    const actionNames = new Set(Object.keys(config.actionRunner));
    if (editor.editorDraft?.actionName.trim()) {
      actionNames.add(editor.editorDraft.actionName.trim());
    }
    return Array.from(actionNames).sort((leftName, rightName) => leftName.localeCompare(rightName));
  }, [config.actionRunner, editor.editorDraft?.actionName]);

  return (
    <section className="dashed-section">
      {rows.actionNames.length === 0 ? (
        <div className="info-banner">{t.customActions.noActions}</div>
      ) : visibleCount === 0 ? (
        <div className="info-banner">{t.customActions.noSearchResults}</div>
      ) : null}
      <CustomActionsList
        groups={groups}
        showGroupHeaders={showGroupHeaders}
        groupNames={groupNames}
        isGroupExpanded={isGroupExpanded}
        onToggleGroup={collapsedGroups.toggle}
        onExpandGroup={expandGroup}
        aliasDraftByActionName={rows.aliasDraftByActionName}
        config={config}
        onEditAction={editor.openEditEditor}
        onRequestDeleteAction={deleteModal.openDeleteModal}
        onRunAction={(actionName) =>
          runModal.openRunModal({
            actionName,
            actionConfig: config.actionRunner[actionName],
          })
        }
        rowPendingByActionName={rows.rowPendingByActionName}
        saveRowMetadata={rows.saveRowMetadata}
        setAliasDraftByActionName={rows.setAliasDraftByActionName}
      />

      {rows.rowSaveErrorMessage ? (
        <div className="error-banner">{rows.rowSaveErrorMessage}</div>
      ) : null}

      {editor.editorMode && editor.editorDraft ? (
        <ActionEditorProvider
          actionRunner={config.actionRunner}
          configuredActionNames={configuredActionNames}
          editor={editor}
        >
          <ActionEditorModal />
        </ActionEditorProvider>
      ) : null}

      {runModal.runActionName ? (
        <RunActionModal
          closeRunModal={runModal.closeRunModal}
          hasRunStarted={runModal.hasRunStarted}
          isRunningAction={runModal.isRunningAction}
          isStopping={runModal.isStopping}
          outputLines={runModal.outputLines}
          runAction={runModal.runAction}
          runActionFeedback={runModal.runActionFeedback}
          runActionName={runModal.runActionName}
          runArgsDraft={runModal.runArgsDraft}
          setRunArgsDraft={runModal.setRunArgsDraft}
          setVerbose={runModal.setVerbose}
          stopAction={runModal.stopAction}
          stopErrorMessage={runModal.stopErrorMessage}
          trimmedLineCount={runModal.trimmedLineCount}
          verbose={runModal.verbose}
        />
      ) : null}

      {deleteModal.pendingDelete ? (
        <DeleteConfirmModal
          closeDeleteModal={deleteModal.closeDeleteModal}
          confirmDelete={deleteModal.confirmDelete}
          errorMessage={rows.rowSaveErrorMessage}
          isDeleting={deleteModal.isDeleting}
          itemName={deleteModal.pendingDelete.label}
          variant="customAction"
        />
      ) : null}
    </section>
  );
}
