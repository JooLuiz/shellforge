import { useCallback, useState } from "react";
import type { DeleteScheduledTaskOptions } from "../../../../shared/types";
import {
  mapScheduledTaskRemovalErrorMessage,
  type ScheduledTaskRemovalErrorMessages,
} from "../utils/scheduledTaskRemovalErrors";
import { mapScheduledTaskToggleErrorMessage } from "../utils/scheduledTaskToggleErrors";

interface UseScheduledTaskActionsInput {
  refreshScheduledTasks: () => Promise<void>;
  setErrorMessage: (message: string | null) => void;
  toggleErrorMessages: {
    adminRequiredErrorMessage: string;
    invalidActionNameMessage: string;
    toggleFailedMessage: string;
    toggleRegistrationFailedMessage: string;
    stillRegisteredMessage: string;
  };
  removalErrorMessages: ScheduledTaskRemovalErrorMessages;
}

interface UseScheduledTaskActionsResult {
  deleteScheduledTask: (fileName: string, options: DeleteScheduledTaskOptions) => Promise<boolean>;
  removeLeftoverTask: (taskName: string) => Promise<boolean>;
  togglingTaskNames: string[];
  resetErrorMessage: () => void;
  toggleTask: (fileName: string, isEnabled: boolean) => Promise<void>;
}

function toMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function useScheduledTaskActions({
  refreshScheduledTasks,
  setErrorMessage,
  toggleErrorMessages,
  removalErrorMessages,
}: UseScheduledTaskActionsInput): UseScheduledTaskActionsResult {
  const [togglingTaskNames, setTogglingTaskNames] = useState<string[]>([]);

  const resetErrorMessage = useCallback((): void => {
    setErrorMessage(null);
  }, [setErrorMessage]);

  const runRemoval = useCallback(
    async (remove: () => Promise<void>, fallbackMessage: string): Promise<boolean> => {
      setErrorMessage(null);
      try {
        await remove();
      } catch (error) {
        setErrorMessage(
          mapScheduledTaskRemovalErrorMessage(toMessage(error, fallbackMessage), removalErrorMessages),
        );
        return false;
      }

      // The removal worked; a failed reload shows its own error in the tab.
      await refreshScheduledTasks().catch(() => undefined);
      return true;
    },
    [refreshScheduledTasks, removalErrorMessages, setErrorMessage],
  );

  const deleteScheduledTask = useCallback(
    (fileName: string, options: DeleteScheduledTaskOptions): Promise<boolean> =>
      runRemoval(() => window.api.scheduledTasks.delete(fileName, options), "Unknown delete error"),
    [runRemoval],
  );

  const removeLeftoverTask = useCallback(
    (taskName: string): Promise<boolean> =>
      runRemoval(() => window.api.scheduledTasks.removeLeftover(taskName), "Unknown remove error"),
    [runRemoval],
  );

  const toggleTask = useCallback(
    async (fileName: string, isEnabled: boolean): Promise<void> => {
      setTogglingTaskNames((previousTaskNames) => [...previousTaskNames, fileName]);
      setErrorMessage(null);
      try {
        await window.api.scheduledTasks.toggle(fileName, isEnabled);
        await refreshScheduledTasks();
      } catch (error) {
        const message = toMessage(error, "Unknown toggle error");
        setErrorMessage(mapScheduledTaskToggleErrorMessage(message, toggleErrorMessages));
        // Show the real state when the toggle half-worked (e.g. removed but not verified).
        await refreshScheduledTasks().catch(() => undefined);
      } finally {
        setTogglingTaskNames((previousTaskNames) =>
          previousTaskNames.filter((taskName) => taskName !== fileName)
        );
      }
    },
    [refreshScheduledTasks, setErrorMessage, toggleErrorMessages],
  );

  return {
    deleteScheduledTask,
    removeLeftoverTask,
    togglingTaskNames,
    resetErrorMessage,
    toggleTask,
  };
}
