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
import { InvokeActionArgsEditor } from "./InvokeActionArgsEditor";
import { SelectFieldBlock } from "./SelectFieldBlock";
import { BooleanFieldBlock } from "./BooleanFieldBlock";
import { getFieldDefinitions } from "./stepFieldDefinitions";
import type { FlowValidationSeverity } from "../../utils/flowValidationUtils";
import { getFieldBlockClassName } from "../../utils/flowValidationUtils";

function fieldBlockClassName(
  fieldValidationByKey: Map<string, FlowValidationSeverity>,
  fieldKey: string,
): string {
  return getFieldBlockClassName("field-block", fieldValidationByKey.get(fieldKey));
}

const FOR_EACH_MODES = [
  { key: "list", label: "Iterate over list" },
  { key: "count", label: "Repeat N times" },
] as const;

const SHELL_MODES = [
  { key: "command", label: "Single command" },
  { key: "commands", label: "Multiple commands" },
] as const;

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
    updateSelectedStep((draft) => {
      const next = { ...draft };
      if (selectedKey === "count") {
        delete next.list;
        if (next.count === undefined) {
          next.count = 1;
        }
      } else {
        delete next.count;
        if (!Array.isArray(next.list)) {
          next.list = [];
        }
      }
      return next;
    });
  };

  const handleShellModeSelect = (selectedKey: string): void => {
    updateSelectedStep((draft) => {
      const next = { ...draft };
      if (selectedKey === "commands") {
        delete next.command;
        if (!Array.isArray(next.commands)) {
          next.commands = [];
        }
      } else {
        delete next.commands;
        if (typeof next.command !== "string") {
          next.command = "";
        }
      }
      return next;
    });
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
        <IfElseConditionEditor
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
