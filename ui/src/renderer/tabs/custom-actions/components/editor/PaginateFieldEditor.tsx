import type { ActionStep } from "../../../../../shared/types";
import type { StepUpdater } from "../../types";
import {
  DEFAULT_MAX_PAGES,
  MAX_PAGES_LIMIT,
  ON_MAX_PAGES_VALUES,
  PAGINATE_LABELS,
  PAGINATE_TYPES,
  PAGINATE_TYPE_HINTS,
  TOKEN_IN_VALUES,
  type PaginateKey,
  type PaginateType,
} from "../../constants/pagination";
import type { FlowValidationSeverity } from "../../utils/flowValidationUtils";
import { getFieldBlockClassName } from "../../utils/flowValidationUtils";
import { setPaginateEnabled, setPaginateField } from "../../utils/paginationStepUpdates";
import { isRecord } from "../../utils/stepUtils";
import { FieldHint } from "./FieldHint";
import { FieldSelect } from "./FieldSelect";

interface PaginateFieldEditorProps {
  fieldValidationByKey: Map<string, FlowValidationSeverity>;
  selectedStep: ActionStep;
  updateSelectedStep: (updater: StepUpdater) => void;
}

interface TextFieldConfig {
  key: PaginateKey;
  hint: string;
  placeholder?: string;
  numeric?: boolean;
}

const TOKEN_TEXT_FIELDS: TextFieldConfig[] = [
  { key: "tokenPath", hint: "Where the next page's token is in the response body, e.g. nextPageToken or meta.next" },
  { key: "tokenParam", hint: "The name the token is sent back as (query parameter or body field), e.g. nextPageToken" },
];

const COMMON_TEXT_FIELDS: TextFieldConfig[] = [
  {
    key: "itemsPath",
    hint: "Optional. The list to collect from each page, e.g. issues. Leave empty when the response body is the list itself",
  },
  { key: "stopPath", hint: "Optional. Stop when this response body value is true, e.g. isLast" },
  {
    key: "maxPages",
    hint: `Optional. Safety limit, 1 to ${MAX_PAGES_LIMIT}. Default ${DEFAULT_MAX_PAGES}`,
    placeholder: String(DEFAULT_MAX_PAGES),
    numeric: true,
  },
];

/** apiRequest "paginate" option: requests every page and joins their items into storeAs.items. */
export function PaginateFieldEditor({
  fieldValidationByKey,
  selectedStep,
  updateSelectedStep,
}: PaginateFieldEditorProps): JSX.Element {
  const paginate = isRecord(selectedStep.paginate) ? selectedStep.paginate : null;
  const isEnabled = selectedStep.paginate !== undefined;
  const type = (typeof paginate?.type === "string" ? paginate.type : "token") as PaginateType;
  const classFor = (fieldKey: string): string =>
    getFieldBlockClassName("field-block", fieldValidationByKey.get(fieldKey));

  const updateField = (key: PaginateKey, rawValue: string): void => {
    updateSelectedStep((stepDraft) => setPaginateField(stepDraft, key, rawValue));
  };
  const textOf = (key: PaginateKey): string => (paginate?.[key] === undefined ? "" : String(paginate[key]));
  const selectValue = (key: PaginateKey, fallback: string): string =>
    typeof paginate?.[key] === "string" ? (paginate[key] as string) : fallback;

  const renderTextField = ({ key, hint, placeholder, numeric }: TextFieldConfig): JSX.Element => (
    <label key={key} className={classFor(`paginate.${key}`)}>
      {PAGINATE_LABELS[key]}
      <FieldHint hint={hint} />
      <input
        inputMode={numeric ? "numeric" : undefined}
        placeholder={placeholder}
        value={textOf(key)}
        onChange={(event) => updateField(key, event.target.value)}
      />
    </label>
  );

  const renderSelect = (key: PaginateKey, hint: string, options: readonly string[], fallback: string): JSX.Element => (
    <label className={classFor(`paginate.${key}`)}>
      {PAGINATE_LABELS[key]}
      <FieldHint hint={hint} />
      <FieldSelect value={selectValue(key, fallback)} onChange={(event) => updateField(key, event.target.value)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </FieldSelect>
    </label>
  );

  return (
    <>
      <label className={classFor("paginate")}>
        Paginate
        <FieldHint hint="Request every page and join their items. Store as then holds { status, headers, body, items, pageCount, stopReason } (status, headers and body from the last page)" />
        <FieldSelect
          value={isEnabled ? "true" : "false"}
          onChange={(event) =>
            updateSelectedStep((stepDraft) => setPaginateEnabled(stepDraft, event.target.value === "true"))
          }
        >
          <option value="false">false</option>
          <option value="true">true</option>
        </FieldSelect>
      </label>

      {isEnabled && (
        <>
          {renderSelect("type", PAGINATE_TYPE_HINTS[type] ?? "How the next page is found", PAGINATE_TYPES, "token")}
          {type === "token" && (
            <>
              {TOKEN_TEXT_FIELDS.map(renderTextField)}
              {renderSelect(
                "tokenIn",
                "query adds the token to the URL; body adds it to the JSON body (needs a method with a body)",
                TOKEN_IN_VALUES,
                "query",
              )}
            </>
          )}
          {COMMON_TEXT_FIELDS.map(renderTextField)}
          {renderSelect(
            "onMaxPages",
            "fail stops the action; stop keeps the items collected so far and prints a warning",
            ON_MAX_PAGES_VALUES,
            "fail",
          )}
        </>
      )}
    </>
  );
}
