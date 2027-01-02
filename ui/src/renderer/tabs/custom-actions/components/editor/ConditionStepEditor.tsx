import type { Dispatch, SetStateAction } from "react";
import type { ActionStep } from "../../../../../shared/types";
import type { StepUpdater } from "../../types";
import type { FlowValidationSeverity } from "../../utils/flowValidationUtils";
import {
  IF_ELSE_MODES,
  applyIfElseMode,
  getIfElseFlatFields,
  getIfElseMode,
  isLosslessSingleConversion,
} from "../../utils/stepModeUpdates";
import { XorModeSelector } from "./XorModeSelector";
import { IfElseConditionEditor } from "./IfElseConditionEditor";
import { IfElseStrayFieldsNotice } from "./IfElseStrayFieldsNotice";

interface ConditionStepEditorProps {
  contextVariables: string[];
  fieldValidationByKey: Map<string, FlowValidationSeverity>;
  selectedStep: ActionStep;
  /** Stable string key for the selected step, used to namespace JSON field draft IDs. */
  selectedStepPathKey: string;
  setJsonDraftByFieldId: Dispatch<SetStateAction<Record<string, string>>>;
  setJsonErrorByFieldId: Dispatch<SetStateAction<Record<string, string>>>;
  updateSelectedStep: (updater: StepUpdater) => void;
}

/** Condition mode toggle plus the single-condition editor, shared by ifElse and while. */
export function ConditionStepEditor({
  contextVariables,
  fieldValidationByKey,
  selectedStep,
  selectedStepPathKey,
  setJsonDraftByFieldId,
  setJsonErrorByFieldId,
  updateSelectedStep,
}: ConditionStepEditorProps): JSX.Element {
  const conditionMode = getIfElseMode(selectedStep);

  const handleModeSelect = (selectedKey: string): void => {
    const dropsRules = selectedKey === "single" && !isLosslessSingleConversion(selectedStep.condition);
    if (
      dropsRules &&
      !window.confirm(
        'Switching to Single condition keeps only the first rule that isn\'t inside a "not" and removes the others. Continue?',
      )
    ) {
      return;
    }

    // Drop a stale JSON draft so the condition field shows the converted value.
    const conditionFieldId = `${selectedStepPathKey}:condition`;
    const withoutConditionField = (byFieldId: Record<string, string>): Record<string, string> => {
      const next = { ...byFieldId };
      delete next[conditionFieldId];
      return next;
    };
    setJsonDraftByFieldId(withoutConditionField);
    setJsonErrorByFieldId(withoutConditionField);
    updateSelectedStep((draft) => applyIfElseMode(draft, selectedKey));
  };

  return (
    <>
      <XorModeSelector
        label="Condition mode"
        options={IF_ELSE_MODES}
        activeKey={conditionMode}
        onSelect={handleModeSelect}
      />

      {conditionMode === "combined" && (
        <IfElseStrayFieldsNotice
          strayFields={getIfElseFlatFields(selectedStep)}
          updateSelectedStep={updateSelectedStep}
        />
      )}

      {conditionMode === "single" && (
        <IfElseConditionEditor
          key={selectedStepPathKey}
          availableVariables={contextVariables}
          fieldValidationByKey={fieldValidationByKey}
          selectedStep={selectedStep}
          updateSelectedStep={updateSelectedStep}
        />
      )}
    </>
  );
}
