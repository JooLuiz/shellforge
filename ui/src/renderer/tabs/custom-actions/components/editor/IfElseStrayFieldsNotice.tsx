import type { StepUpdater } from "../../types";
import { removeIfElseFlatFields } from "../../utils/stepModeUpdates";

interface IfElseStrayFieldsNoticeProps {
  strayFields: string[];
  updateSelectedStep: (updater: StepUpdater) => void;
}

/**
 * Combined mode hides left/operator/right/flags. When a step has them next to "condition"
 * (e.g. a hand-edited config), this is the only way to see and remove them.
 */
export function IfElseStrayFieldsNotice({
  strayFields,
  updateSelectedStep,
}: IfElseStrayFieldsNoticeProps): JSX.Element | null {
  if (strayFields.length === 0) {
    return null;
  }

  return (
    <div className="field-block">
      <p className="action-settings-hint">
        This step also has single-condition fields ({strayFields.join(", ")}). A step uses either a
        combined condition or a single one, so remove them.
      </p>
      <button
        type="button"
        className="button button-red"
        onClick={() => updateSelectedStep(removeIfElseFlatFields)}
      >
        Remove single-condition fields
      </button>
    </div>
  );
}
