import { useCallback, useEffect, useRef, useState } from "react";
import type { AppConfig } from "../../../../shared/types";

/** Builds the config to save from the latest one, or returns null to skip the save. */
export type RowConfigBuilder = (latestConfig: AppConfig) => AppConfig | null;

interface UseSerializedRowSavesInput {
  config: AppConfig;
  onSave: (nextConfig: AppConfig) => Promise<void>;
}

interface UseSerializedRowSavesResult {
  rowPendingByActionName: Record<string, boolean>;
  rowSaveErrorMessage: string | null;
  runRowSave: (actionName: string, buildNextConfig: RowConfigBuilder) => Promise<boolean>;
}

/**
 * Runs row saves one at a time. Each save builds its config when it starts,
 * from the latest saved config, so quick edits on several rows never overwrite each other.
 */
export function useSerializedRowSaves({
  config,
  onSave,
}: UseSerializedRowSavesInput): UseSerializedRowSavesResult {
  const latestConfigRef = useRef(config);
  const ownWritesRef = useRef(new WeakSet<AppConfig>());
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const pendingCountRef = useRef(new Map<string, number>());
  const [rowPendingByActionName, setRowPendingByActionName] = useState<
    Record<string, boolean>
  >({});
  const [rowSaveErrorMessage, setRowSaveErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    // A config this hook wrote is already in the ref; adopting it again could
    // roll the ref back past a newer write that finished before this render.
    if (!ownWritesRef.current.has(config)) {
      latestConfigRef.current = config;
    }
  }, [config]);

  const changePendingCount = useCallback((actionName: string, delta: number): void => {
    const nextCount = (pendingCountRef.current.get(actionName) ?? 0) + delta;
    if (nextCount > 0) {
      pendingCountRef.current.set(actionName, nextCount);
    } else {
      pendingCountRef.current.delete(actionName);
    }
    const isPending = nextCount > 0;
    setRowPendingByActionName((previousPendingByActionName) => {
      if ((previousPendingByActionName[actionName] ?? false) === isPending) {
        return previousPendingByActionName;
      }
      const nextPendingByActionName = { ...previousPendingByActionName };
      if (isPending) {
        nextPendingByActionName[actionName] = true;
      } else {
        delete nextPendingByActionName[actionName];
      }
      return nextPendingByActionName;
    });
  }, []);

  const runRowSave = useCallback(
    (actionName: string, buildNextConfig: RowConfigBuilder): Promise<boolean> => {
      // Cleared when the user starts a save, not when a queued save starts,
      // so an earlier save's failure is not hidden by the next queued one.
      setRowSaveErrorMessage(null);
      changePendingCount(actionName, 1);
      const saveTask = async (): Promise<boolean> => {
        try {
          const nextConfig = buildNextConfig(latestConfigRef.current);
          if (!nextConfig) {
            return false;
          }
          await onSave(nextConfig);
          ownWritesRef.current.add(nextConfig);
          latestConfigRef.current = nextConfig;
          return true;
        } catch (error) {
          const message = error instanceof Error ? error.message : "Unknown save error";
          setRowSaveErrorMessage(message);
          return false;
        } finally {
          changePendingCount(actionName, -1);
        }
      };
      const run = queueRef.current.then(saveTask);
      queueRef.current = run.catch(() => undefined);
      return run;
    },
    [changePendingCount, onSave],
  );

  return { rowPendingByActionName, rowSaveErrorMessage, runRowSave };
}
