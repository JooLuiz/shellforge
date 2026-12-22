import fs from "node:fs";
import path from "node:path";

/** Records that config changed but $PROFILE has not been written yet, across restarts. */
export interface SyncOwedMarker {
  mark: () => void;
  clear: () => void;
  isSet: () => boolean;
}

/**
 * Sync fs on a tiny file keeps mark/clear in call order. Failures are ignored: the marker
 * only improves the startup message and must never break a save.
 */
export function createSyncOwedMarker(getFilePath: () => string): SyncOwedMarker {
  return {
    mark: () => {
      try {
        const filePath = getFilePath();
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, new Date().toISOString(), "utf8");
      } catch {
        // Ignored on purpose.
      }
    },
    clear: () => {
      try {
        fs.rmSync(getFilePath(), { force: true });
      } catch {
        // Ignored on purpose.
      }
    },
    isSet: () => {
      try {
        return fs.existsSync(getFilePath());
      } catch {
        return false;
      }
    },
  };
}
