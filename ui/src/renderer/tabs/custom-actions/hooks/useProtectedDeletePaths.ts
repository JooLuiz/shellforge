import { useEffect, useState } from "react";
import type { ProtectedDeletePaths } from "../../../../shared/types";

/** Folders deletePath refuses, loaded once from the main process; null until loaded. */
export function useProtectedDeletePaths(): ProtectedDeletePaths | null {
  const [protectedPaths, setProtectedPaths] = useState<ProtectedDeletePaths | null>(null);

  useEffect(() => {
    let isActive = true;
    const loadProtectedPaths = window.api?.paths?.protectedDeleteTargets;
    if (!loadProtectedPaths) {
      return undefined;
    }

    // Without the list the editor skips this check; the runner still refuses these folders.
    loadProtectedPaths()
      .then((nextProtectedPaths) => {
        if (isActive) {
          setProtectedPaths(nextProtectedPaths);
        }
      })
      .catch(() => undefined);

    return () => {
      isActive = false;
    };
  }, []);

  return protectedPaths;
}
