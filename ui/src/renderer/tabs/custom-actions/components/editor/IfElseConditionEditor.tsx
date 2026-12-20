import { useState } from "react";
import type { ActionStep } from "../../../../../shared/types";
import type { StepUpdater } from "../../types";
import type { FlowValidationSeverity } from "../../utils/flowValidationUtils";
import { getFieldBlockClassName } from "../../utils/flowValidationUtils";
import {
  IF_ELSE_OPERATOR_LABELS,
  IF_ELSE_OPERATORS,
  isIfElseOperator,
  isPathOperator,
  operatorNeedsRight,
} from "../../utils/ifElseOperators";
import {
  formatRightForDisplay,
  normalizeRightForOperator,
  parseRightInput,
} from "../../utils/ifElseRightOperand";
import { FieldHint } from "./FieldHint";
import { FieldSelect } from "./FieldSelect";
import { InterpolatedStringField } from "./InterpolatedStringField";

const RIGHT_OPERAND_HINTS: Record<string, string> = {
  default: "Second value for the comparison — supports context and env interpolation",
  contains: "Text to find in the value, or an item to find in a list — supports interpolation",
  in: 'A JSON list like ["dev", "prod"], a {{context.*}} list, or text that should contain the compare value',
  matches: "JavaScript regular expression tested against the compare value",
};

const RIGHT_OPERAND_EXAMPLES: Record<string, string> = {
  contains: "plan",
  in: '["dev", "prod"] or {{context.allowedEnvs}}',
  matches: String.raw`^[A-Z]+-\d+$`,
};

/** Render with key={step path} so the typed "Compare against" text resets when another step is selected. */
interface IfElseConditionEditorProps {
  availableVariables: readonly string[];
  fieldValidationByKey: Map<string, FlowValidationSeverity>;
  selectedStep: ActionStep;
  updateSelectedStep: (updater: StepUpdater) => void;
}

export function IfElseConditionEditor({
  availableVariables,
  fieldValidationByKey,
  selectedStep,
  updateSelectedStep,
}: IfElseConditionEditorProps): JSX.Element {
  const leftValue = String(selectedStep.left ?? "");
  const rawOperator = String(selectedStep.operator ?? "");
  const operatorValue: string = isIfElseOperator(rawOperator) ? rawOperator : "eq";
  // The text as typed, so a list parsed mid-edit is not reformatted under the caret.
  const [rightDraft, setRightDraft] = useState<string | null>(null);
  const rightValue = rightDraft ?? formatRightForDisplay(selectedStep.right);
  const showRightOperand = operatorNeedsRight(operatorValue);
  const isPathCheck = isPathOperator(operatorValue);
  const flagsValue = String(selectedStep.flags ?? "");

  return (
    <>
      <label className={getFieldBlockClassName("field-block", fieldValidationByKey.get("left"))}>
        {isPathCheck ? "Path" : "Compare value"}
        {isPathCheck ? (
          <FieldHint
            hint="File or folder path to check — supports context and env interpolation; relative paths resolve from the runner's working directory"
            example="C:\workspaces\{{context.ticket}}"
          />
        ) : (
          <FieldHint
            hint="Runtime value to compare — must be a single {{context.*}}, {{env.*}} or {{date.*}} placeholder"
            example="{{context.retries}}"
          />
        )}
        <InterpolatedStringField
          value={leftValue}
          availableVariables={availableVariables}
          placeholder={isPathCheck ? String.raw`C:\path\{{context.name}}` : "{{context.variableName}}"}
          onChange={(nextValue) =>
            updateSelectedStep((stepDraft) => ({ ...stepDraft, left: nextValue }))
          }
        />
      </label>

      <label className={getFieldBlockClassName("field-block", fieldValidationByKey.get("operator"))}>
        Operator
        <FieldSelect
          value={operatorValue}
          onChange={(event) => {
            const nextOperator = event.target.value;
            setRightDraft(null);
            updateSelectedStep((stepDraft) => {
              const nextStep: ActionStep = { ...stepDraft, operator: nextOperator };
              if (!operatorNeedsRight(nextOperator)) {
                delete nextStep.right;
              } else {
                nextStep.right = normalizeRightForOperator(nextStep.right, nextOperator);
              }
              if (nextOperator !== "matches") {
                delete nextStep.flags;
              }
              return nextStep;
            });
          }}
        >
          {IF_ELSE_OPERATORS.map((operator) => (
            <option key={operator} value={operator}>
              {IF_ELSE_OPERATOR_LABELS[operator]}
            </option>
          ))}
        </FieldSelect>
      </label>

      {showRightOperand ? (
        <label className={getFieldBlockClassName("field-block", fieldValidationByKey.get("right"))}>
          {operatorValue === "matches" ? "Pattern" : "Compare against"}
          <FieldHint
            hint={RIGHT_OPERAND_HINTS[operatorValue] ?? RIGHT_OPERAND_HINTS.default}
            example={RIGHT_OPERAND_EXAMPLES[operatorValue] ?? "3"}
          />
          <InterpolatedStringField
            value={rightValue}
            availableVariables={availableVariables}
            onChange={(nextValue) => {
              setRightDraft(nextValue);
              updateSelectedStep((stepDraft) => ({
                ...stepDraft,
                right: parseRightInput(nextValue, operatorValue),
              }));
            }}
          />
        </label>
      ) : null}

      {operatorValue === "matches" ? (
        <label className={getFieldBlockClassName("field-block", fieldValidationByKey.get("flags"))}>
          Regex flags
          <FieldHint hint="Optional: i (ignore case), m, s, u" example="i" />
          <InterpolatedStringField
            value={flagsValue}
            availableVariables={availableVariables}
            onChange={(nextValue) =>
              updateSelectedStep((stepDraft) => {
                const nextStep: ActionStep = { ...stepDraft, flags: nextValue };
                if (nextValue.length === 0) {
                  delete nextStep.flags;
                }
                return nextStep;
              })
            }
          />
        </label>
      ) : null}
    </>
  );
}
