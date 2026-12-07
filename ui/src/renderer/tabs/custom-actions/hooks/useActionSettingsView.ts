import { useCallback, useEffect, useState } from "react";
import type { StepPath } from "../../../../shared/types";

interface UseActionSettingsViewInput {
  selectedStepPath: StepPath | null;
  setSelectedStepPath: (nextPath: StepPath | null) => void;
}

interface UseActionSettingsViewResult {
  isSettingsOpen: boolean;
  toggleSettings: () => void;
}

/**
 * Whether the right-hand panel shows Action settings instead of Step Details.
 * Opening clears the step selection; selecting any step closes the settings.
 */
export function useActionSettingsView({
  selectedStepPath,
  setSelectedStepPath,
}: UseActionSettingsViewInput): UseActionSettingsViewResult {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  useEffect(() => {
    if (selectedStepPath !== null) {
      setIsSettingsOpen(false);
    }
  }, [selectedStepPath]);

  const toggleSettings = useCallback(() => {
    if (isSettingsOpen) {
      setIsSettingsOpen(false);
      return;
    }

    setSelectedStepPath(null);
    setIsSettingsOpen(true);
  }, [isSettingsOpen, setSelectedStepPath]);

  return { isSettingsOpen, toggleSettings };
}
