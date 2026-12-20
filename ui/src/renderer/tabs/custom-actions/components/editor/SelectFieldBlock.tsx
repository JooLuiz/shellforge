import type { StepFieldDefinition, StepUpdater } from "../../types";
import { updateStepValue } from "../../utils/stepUtils";
import { FieldHint } from "./FieldHint";
import { FieldSelect } from "./FieldSelect";

interface SelectFieldBlockProps {
  className: string;
  fieldDefinition: StepFieldDefinition;
  fieldValue: unknown;
  /** invokeAction "name" lists the configured actions and stores a plain string. */
  isInvokeActionNameField: boolean;
  configuredActionNames: string[];
  updateSelectedStep: (updater: StepUpdater) => void;
}

function resolveEmptyOptionLabel(
  fieldDefinition: StepFieldDefinition,
  isInvokeActionNameField: boolean,
): string | null {
  if (isInvokeActionNameField) {
    return "Select action…";
  }

  return fieldDefinition.emptyOptionLabel ?? null;
}

export function SelectFieldBlock({
  className,
  fieldDefinition,
  fieldValue,
  isInvokeActionNameField,
  configuredActionNames,
  updateSelectedStep,
}: SelectFieldBlockProps): JSX.Element {
  const selectOptions = isInvokeActionNameField
    ? configuredActionNames
    : fieldDefinition.options ?? [];
  const currentValue = String(fieldValue ?? "");
  const hasCurrentValueOption =
    currentValue.length > 0 && !selectOptions.includes(currentValue);
  const emptyOptionLabel = resolveEmptyOptionLabel(fieldDefinition, isInvokeActionNameField);

  return (
    <label className={className}>
      {fieldDefinition.label}
      <FieldHint hint={fieldDefinition.hint} example={fieldDefinition.example} />
      <FieldSelect
        value={currentValue}
        onChange={(event) =>
          updateSelectedStep((stepDraft) =>
            updateStepValue(
              stepDraft,
              fieldDefinition.key,
              isInvokeActionNameField ? "string" : fieldDefinition.type,
              event.target.value,
            ),
          )
        }
      >
        {emptyOptionLabel !== null ? <option value="">{emptyOptionLabel}</option> : null}
        {hasCurrentValueOption ? (
          <option value={currentValue}>{currentValue}</option>
        ) : null}
        {selectOptions.map((optionValue) => (
          <option key={optionValue} value={optionValue}>
            {optionValue}
          </option>
        ))}
      </FieldSelect>
    </label>
  );
}
