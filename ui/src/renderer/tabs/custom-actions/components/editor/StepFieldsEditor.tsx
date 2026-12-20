import type { Dispatch, SetStateAction } from "react";
import { SUPPORTED_ACTION_TYPES } from "../../constants";
import type { ActionConfig, ActionStep } from "../../../../../shared/types";
import type { StepUpdater } from "../../types";
import { formatActionTypeLabel } from "../../utils/formatActionTypeLabel";
import { FieldSelect } from "./FieldSelect";
import { JsonFieldEditor } from "./JsonFieldEditor";
import { StringFieldBlock } from "./StringFieldBlock";
import { ObjectFieldEditor } from "./ObjectFieldEditor";
import { StringArrayFieldEditor } from "./StringArrayFieldEditor";
import { XorModeSelector } from "./XorModeSelector";
import { IfElseConditionEditor } from "./IfElseConditionEditor";
import { IfElseStrayFieldsNotice } from "./IfElseStrayFieldsNotice";
import { InvokeActionArgsEditor } from "./InvokeActionArgsEditor";
import { SelectFieldBlock } from "./SelectFieldBlock";
import { BooleanFieldBlock } from "./BooleanFieldBlock";
import { getFieldDefinitions } from "./stepFieldDefinitions";
import type { FlowValidationSeverity } from "../../utils/flowValidationUtils";
import { getFieldBlockClassName } from "../../utils/flowValidationUtils";
import {
  FOR_EACH_MODES,
  IF_ELSE_MODES,
  SHELL_MODES,
  applyForEachMode,
  applyIfElseMode,
  applyShellMode,
  getIfElseFlatFields,
  getIfElseMode,
  isLosslessSingleConversion,
} from "../../utils/stepModeUpdates";

function fieldBlockClassName(
  fieldValidationByKey: Map<string, FlowValidationSeverity>,
  fieldKey: string,
): string {
  return getFieldBlockClassName("field-block", fieldValidationByKey.get(fieldKey));
}

interface StepFieldsEditorProps {
  actionRunner: Record<string, ActionConfig>;
  changeSelectedStepAction: (nextActionType: string) => void;
  configuredActionNames: string[];
  contextVariables: string[];
  fieldValidationByKey: Map<string, FlowValidationSeverity>;
  jsonDraftByFieldId: Record<string, string>;
  jsonErrorByFieldId: Record<string, string>;
  selectedStep: ActionStep;
  /** Stable string key for the selected step, used to namespace JSON field draft IDs. */
  selectedStepPathKey: string;
  setJsonDraftByFieldId: Dispatch<SetStateAction<Record<string, string>>>;
  setJsonErrorByFieldId: Dispatch<SetStateAction<Record<string, string>>>;
  updateSelectedStep: (updater: StepUpdater) => void;
}

export function StepFieldsEditor({
  actionRunner,
  changeSelectedStepAction,
  configuredActionNames,
  contextVariables,
  fieldValidationByKey,
  jsonDraftByFieldId,
  jsonErrorByFieldId,
  selectedStep,
  selectedStepPathKey,
  setJsonDraftByFieldId,
  setJsonErrorByFieldId,
  updateSelectedStep,
}: StepFieldsEditorProps): JSX.Element {
  const allFieldDefinitions = getFieldDefinitions(selectedStep);

  const handleForEachModeSelect = (selectedKey: string): void => {
    updateSelectedStep((draft) => applyForEachMode(draft, selectedKey));
  };

  const handleShellModeSelect = (selectedKey: string): void => {
    updateSelectedStep((draft) => applyShellMode(draft, selectedKey));
  };

  const handleIfElseModeSelect = (selectedKey: string): void => {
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
      <label className="field-block">
        Step action
        <FieldSelect
          value={selectedStep.action}
          onChange={(event) => changeSelectedStepAction(event.target.value)}
        >
          {SUPPORTED_ACTION_TYPES.map((actionType) => (
            <option key={actionType} value={actionType}>
              {formatActionTypeLabel(actionType)}
            </option>
          ))}
        </FieldSelect>
      </label>

      {selectedStep.action === "forEach" && (
        <XorModeSelector
          label="Iteration mode"
          options={FOR_EACH_MODES}
          activeKey={selectedStep.count !== undefined ? "count" : "list"}
          onSelect={handleForEachModeSelect}
        />
      )}

      {selectedStep.action === "shell" && (
        <XorModeSelector
          label="Command mode"
          options={SHELL_MODES}
          activeKey={selectedStep.commands !== undefined ? "commands" : "command"}
          onSelect={handleShellModeSelect}
        />
      )}

      {selectedStep.action === "ifElse" && (
        <XorModeSelector
          label="Condition mode"
          options={IF_ELSE_MODES}
          activeKey={getIfElseMode(selectedStep)}
          onSelect={handleIfElseModeSelect}
        />
      )}

      {selectedStep.action === "ifElse" && getIfElseMode(selectedStep) === "combined" && (
        <IfElseStrayFieldsNotice
          strayFields={getIfElseFlatFields(selectedStep)}
          updateSelectedStep={updateSelectedStep}
        />
      )}

      {selectedStep.action === "ifElse" && getIfElseMode(selectedStep) === "single" && (
        <IfElseConditionEditor
          key={selectedStepPathKey}
          availableVariables={contextVariables}
          fieldValidationByKey={fieldValidationByKey}
          selectedStep={selectedStep}
          updateSelectedStep={updateSelectedStep}
        />
      )}

      {allFieldDefinitions.map((fieldDefinition) => {
        const fieldValue = selectedStep[fieldDefinition.key];
        const selectedFieldId = `${selectedStepPathKey}:${fieldDefinition.key}`;

        if (fieldDefinition.type === "boolean") {
          return (
            <BooleanFieldBlock
              key={fieldDefinition.key}
              className={fieldBlockClassName(fieldValidationByKey, fieldDefinition.key)}
              fieldDefinition={fieldDefinition}
              fieldValue={fieldValue}
              updateSelectedStep={updateSelectedStep}
            />
          );
        }

        if (fieldDefinition.type === "stringArray") {
          return (
            <StringArrayFieldEditor
              key={fieldDefinition.key}
              availableVariables={contextVariables}
              fieldKey={fieldDefinition.key}
              hint={fieldDefinition.hint}
              example={fieldDefinition.example}
              label={fieldDefinition.label}
              supportsInterpolation={fieldDefinition.supportsInterpolation === true}
              value={fieldValue}
              updateSelectedStep={updateSelectedStep}
            />
          );
        }

        if (
          selectedStep.action === "invokeAction" &&
          fieldDefinition.key === "args"
        ) {
          return (
            <InvokeActionArgsEditor
              key={fieldDefinition.key}
              actionRunner={actionRunner}
              availableVariables={contextVariables}
              fieldValidationByKey={fieldValidationByKey}
              invokedActionName={String(selectedStep.name ?? "")}
              value={fieldValue}
              updateSelectedStep={updateSelectedStep}
            />
          );
        }

        if (fieldDefinition.type === "object") {
          return (
            <ObjectFieldEditor
              key={fieldDefinition.key}
              allowsPlaceholder={fieldDefinition.allowsPlaceholder}
              availableVariables={contextVariables}
              fieldKey={fieldDefinition.key}
              hint={fieldDefinition.hint}
              example={fieldDefinition.example}
              label={fieldDefinition.label}
              validationSeverity={fieldValidationByKey.get(fieldDefinition.key)}
              value={fieldValue}
              updateSelectedStep={updateSelectedStep}
            />
          );
        }

        if (fieldDefinition.type === "json") {
          return (
            <JsonFieldEditor
              key={fieldDefinition.key}
              availableVariables={contextVariables}
              fieldKey={fieldDefinition.key}
              hint={fieldDefinition.hint}
              example={fieldDefinition.example}
              jsonDraftByFieldId={jsonDraftByFieldId}
              jsonErrorByFieldId={jsonErrorByFieldId}
              label={fieldDefinition.label}
              selectedFieldId={selectedFieldId}
              supportsInterpolation={fieldDefinition.supportsInterpolation === true}
              value={fieldValue}
              setJsonDraftByFieldId={setJsonDraftByFieldId}
              setJsonErrorByFieldId={setJsonErrorByFieldId}
              updateSelectedStep={updateSelectedStep}
            />
          );
        }

        const isInvokeActionNameField =
          selectedStep.action === "invokeAction" && fieldDefinition.key === "name";

        if (fieldDefinition.type === "select" || isInvokeActionNameField) {
          return (
            <SelectFieldBlock
              key={fieldDefinition.key}
              className={fieldBlockClassName(fieldValidationByKey, fieldDefinition.key)}
              fieldDefinition={fieldDefinition}
              fieldValue={fieldValue}
              isInvokeActionNameField={isInvokeActionNameField}
              configuredActionNames={configuredActionNames}
              updateSelectedStep={updateSelectedStep}
            />
          );
        }

        return (
          <StringFieldBlock
            key={fieldDefinition.key}
            availableVariables={contextVariables}
            className={fieldBlockClassName(fieldValidationByKey, fieldDefinition.key)}
            fieldDefinition={fieldDefinition}
            fieldValue={fieldValue}
            updateSelectedStep={updateSelectedStep}
          />
        );
      })}
    </>
  );
}
