import { useCallback, useEffect, useState } from "react";
import type { ScheduledTasksOverview } from "../../shared/types";

type ScheduledTasksLoadStatus = "idle" | "loading" | "loaded" | "error";

const EMPTY_OVERVIEW: ScheduledTasksOverview = { tasks: [], leftoverTasks: [] };

interface UseScheduledTasksOverviewInput {
  /** Loads once, the first time this becomes true. */
  isActive: boolean;
  unknownLoadErrorMessage: string;
}

interface UseScheduledTasksOverviewResult {
  overview: ScheduledTasksOverview;
  isLoading: boolean;
  loadError: string | null;
  refresh: () => Promise<void>;
}

/** Scheduled task scripts plus their Windows Task Scheduler state, loaded through the desktop bridge. */
export function useScheduledTasksOverview({
  isActive,
  unknownLoadErrorMessage,
}: UseScheduledTasksOverviewInput): UseScheduledTasksOverviewResult {
  const [overview, setOverview] = useState<ScheduledTasksOverview>(EMPTY_OVERVIEW);
  const [loadStatus, setLoadStatus] = useState<ScheduledTasksLoadStatus>("idle");
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    setLoadStatus("loading");
    setLoadError(null);
    try {
      if (!window.api?.scheduledTasks) {
        throw new Error("Desktop bridge unavailable");
      }
      setOverview(await window.api.scheduledTasks.list());
      setLoadStatus("loaded");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : unknownLoadErrorMessage);
      setLoadStatus("error");
      throw error;
    }
  }, [unknownLoadErrorMessage]);

  useEffect(() => {
    if (!isActive || loadStatus !== "idle") {
      return;
    }

    void refresh().catch(() => {
      // Error state is already set inside refresh.
    });
  }, [isActive, loadStatus, refresh]);

  return { overview, isLoading: loadStatus === "loading", loadError, refresh };
}
