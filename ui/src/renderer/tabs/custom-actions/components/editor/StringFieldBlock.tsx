import type { StepFieldDefinition, StepUpdater } from "../../types";
import { updateStepValue } from "../../utils/stepUtils";
import { FieldHint } from "./FieldHint";
import { InterpolatedStringField } from "./InterpolatedStringField";

interface StringFieldBlockProps {
  availableVariables: readonly string[];
  className: string;
  fieldDefinition: StepFieldDefinition;
  fieldValue: unknown;
  updateSelectedStep: (updater: StepUpdater) => void;
}

const MULTILINE_ROWS = 6;

/** Text-like field: interpolated input, multi-line code area, or plain input (also used for numbers). */
export function StringFieldBlock({
  availableVariables,
  className,
  fieldDefinition,
  fieldValue,
  updateSelectedStep,
}: StringFieldBlockProps): JSX.Element {
  const textValue = String(fieldValue ?? "");

  const handleChange = (nextValue: string): void => {
    updateSelectedStep((stepDraft) =>
      updateStepValue(
        stepDraft,
        fieldDefinition.key,
        fieldDefinition.type,
        nextValue,
        fieldDefinition.removeWhenEmpty === true,
      ),
    );
  };

  const renderInput = (): JSX.Element => {
    if (fieldDefinition.supportsInterpolation && fieldDefinition.type === "string") {
      return (
        <InterpolatedStringField
          value={textValue}
          availableVariables={availableVariables}
          onChange={handleChange}
        />
      );
    }

    if (fieldDefinition.multiline && fieldDefinition.type === "string") {
      return (
        <textarea
          className="code-field"
          rows={MULTILINE_ROWS}
          spellCheck={false}
          value={textValue}
          onChange={(event) => handleChange(event.target.value)}
        />
      );
    }

    return (
      <input
        value={textValue}
        placeholder={fieldDefinition.placeholder}
        onChange={(event) => handleChange(event.target.value)}
      />
    );
  };

  return (
    <label className={className}>
      {fieldDefinition.label}
      <FieldHint hint={fieldDefinition.hint} example={fieldDefinition.example} />
      {renderInput()}
    </label>
  );
}
