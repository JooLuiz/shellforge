import { useCallback, useState } from "react";
import { isRegisteredStatus } from "../../../../shared/scheduledTaskRegistration";
import type { DeleteScheduledTaskOptions, ScheduledTaskRecord } from "../../../../shared/types";
import { useDeleteConfirmModal } from "../../../hooks/useDeleteConfirmModal";

interface UseScheduledTaskDeleteInput {
  canManageTasks: boolean;
  deleteScheduledTask: (fileName: string, options: DeleteScheduledTaskOptions) => Promise<boolean>;
  tasks: ScheduledTaskRecord[];
}

interface UseScheduledTaskDeleteResult extends ReturnType<typeof useDeleteConfirmModal> {
  /** True when the pending task is (or may be) in Task Scheduler, so the modal asks about removing it there. */
  offersUnregister: boolean;
  /** True when Task Scheduler couldn't be read for the pending task. */
  isStatusUnknown: boolean;
  setUnregister: (unregister: boolean) => void;
  unregister: boolean;
}

function findTask(tasks: ScheduledTaskRecord[], fileName: string): ScheduledTaskRecord | undefined {
  return tasks.find((candidate) => candidate.fileName === fileName);
}

/**
 * True when the script's task is registered, or when Task Scheduler couldn't be read and the
 * script names a task (without a `$TaskName` there is nothing to remove).
 */
function mayHaveWindowsTask(task: ScheduledTaskRecord | undefined): boolean {
  if (task === undefined) {
    return false;
  }
  if (isRegisteredStatus(task.registrationStatus)) {
    return true;
  }
  return (
    task.registrationStatus === "unknown" &&
    (task.parseError === undefined || task.taskName !== undefined)
  );
}

/** Delete confirmation for a task script, with the "also remove from Task Scheduler" choice. */
export function useScheduledTaskDelete({
  canManageTasks,
  deleteScheduledTask,
  tasks,
}: UseScheduledTaskDeleteInput): UseScheduledTaskDeleteResult {
  const [unregister, setUnregister] = useState(true);

  const deleteItem = useCallback(
    (fileName: string): Promise<boolean> =>
      deleteScheduledTask(fileName, {
        unregister: canManageTasks && unregister && mayHaveWindowsTask(findTask(tasks, fileName)),
      }),
    [canManageTasks, deleteScheduledTask, tasks, unregister],
  );

  const modal = useDeleteConfirmModal({ deleteItem });
  const { openDeleteModal: openModal } = modal;

  const openDeleteModal = useCallback(
    (fileName: string, label?: string): void => {
      setUnregister(true);
      openModal(fileName, label);
    },
    [openModal],
  );

  const pendingTask = modal.pendingDelete === null ? undefined : findTask(tasks, modal.pendingDelete.id);

  return {
    ...modal,
    openDeleteModal,
    offersUnregister: mayHaveWindowsTask(pendingTask),
    isStatusUnknown: pendingTask?.registrationStatus === "unknown",
    setUnregister,
    unregister,
  };
}
