import type { StepFieldDefinition, StepUpdater } from "../../types";
import { updateStepValue } from "../../utils/stepUtils";
import { FieldHint } from "./FieldHint";
import { FieldSelect } from "./FieldSelect";

interface BooleanFieldBlockProps {
  className: string;
  fieldDefinition: StepFieldDefinition;
  fieldValue: unknown;
  updateSelectedStep: (updater: StepUpdater) => void;
}

export function BooleanFieldBlock({
  className,
  fieldDefinition,
  fieldValue,
  updateSelectedStep,
}: BooleanFieldBlockProps): JSX.Element {
  return (
    <label className={className}>
      {fieldDefinition.label}
      <FieldHint hint={fieldDefinition.hint} example={fieldDefinition.example} />
      <FieldSelect
        value={(typeof fieldValue === "boolean" ? fieldValue : fieldDefinition.defaultBoolean === true) ? "true" : "false"}
        onChange={(event) =>
          updateSelectedStep((stepDraft) =>
            updateStepValue(stepDraft, fieldDefinition.key, fieldDefinition.type, event.target.value),
          )
        }
      >
        <option value="false">false</option>
        <option value="true">true</option>
      </FieldSelect>
    </label>
  );
}
