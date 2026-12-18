import type { ActionStep } from "../../../../../shared/types";
import type { StepUpdater } from "../../types";
import {
  DEFAULT_RETRY_DELAY_MS,
  RETRY_BACKOFFS,
  RETRY_BACKOFF_HINTS,
  type RetryBackoff,
  type RetryKey,
} from "../../constants/retry";
import type { FlowValidationSeverity } from "../../utils/flowValidationUtils";
import { getFieldBlockClassName } from "../../utils/flowValidationUtils";
import { setRetryEnabled, setRetryField } from "../../utils/retryStepUpdates";
import { isRecord } from "../../utils/stepUtils";
import { FieldHint } from "./FieldHint";
import { FieldSelect } from "./FieldSelect";

interface RetryFieldEditorProps {
  fieldValidationByKey: Map<string, FlowValidationSeverity>;
  selectedStep: ActionStep;
  updateSelectedStep: (updater: StepUpdater) => void;
}

/** "retry" option: re-runs the step after a failure, waiting between attempts. */
export function RetryFieldEditor({
  fieldValidationByKey,
  selectedStep,
  updateSelectedStep,
}: RetryFieldEditorProps): JSX.Element {
  const retry = isRecord(selectedStep.retry) ? selectedStep.retry : null;
  const isEnabled = selectedStep.retry !== undefined;
  // Each input is highlighted from its own issue key ("retry.times", ...); "retry" is the toggle.
  const classFor = (fieldKey: string): string =>
    getFieldBlockClassName("field-block", fieldValidationByKey.get(fieldKey));
  const backoff = (typeof retry?.backoff === "string" ? retry.backoff : "fixed") as RetryBackoff;
  const usesGrowingBackoff = backoff === "linear" || backoff === "exponential";

  const updateField = (key: RetryKey, rawValue: string): void => {
    updateSelectedStep((stepDraft) => setRetryField(stepDraft, key, rawValue));
  };

  const textOf = (key: RetryKey): string => (retry?.[key] === undefined ? "" : String(retry[key]));

  return (
    <>
      <label className={classFor("retry")}>
        Retry on failure
        <FieldHint hint="Run the step again when it fails (throws an error), waiting between attempts" />
        <FieldSelect
          value={isEnabled ? "true" : "false"}
          onChange={(event) =>
            updateSelectedStep((stepDraft) => setRetryEnabled(stepDraft, event.target.value === "true"))
          }
        >
          <option value="false">false</option>
          <option value="true">true</option>
        </FieldSelect>
      </label>

      {isEnabled && (
        <>
          <label className={classFor("retry.times")}>
            Retries (after the first attempt)
            <FieldHint hint="Extra attempts after the first one fails: 2 = up to 3 attempts in total" />
            <input
              inputMode="numeric"
              value={textOf("times")}
              onChange={(event) => updateField("times", event.target.value)}
            />
          </label>

          <label className={classFor("retry.delayMs")}>
            Delay between attempts (ms)
            <FieldHint hint={`Optional. Default ${DEFAULT_RETRY_DELAY_MS} ms`} />
            <input
              inputMode="numeric"
              placeholder={String(DEFAULT_RETRY_DELAY_MS)}
              value={textOf("delayMs")}
              onChange={(event) => updateField("delayMs", event.target.value)}
            />
          </label>

          <label className={classFor("retry.backoff")}>
            Backoff
            <FieldHint hint={RETRY_BACKOFF_HINTS[backoff] ?? "How the delay grows between attempts"} />
            <FieldSelect value={backoff} onChange={(event) => updateField("backoff", event.target.value)}>
              {RETRY_BACKOFFS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </FieldSelect>
          </label>

          {usesGrowingBackoff && (
            <label className={classFor("retry.maxDelayMs")}>
              Max delay (ms)
              <FieldHint hint="Optional. No single wait is longer than this" />
              <input
                inputMode="numeric"
                value={textOf("maxDelayMs")}
                onChange={(event) => updateField("maxDelayMs", event.target.value)}
              />
            </label>
          )}
        </>
      )}
    </>
  );
}
