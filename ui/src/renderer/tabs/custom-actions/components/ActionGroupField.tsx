import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "../../../i18n";
import { resolveGroupName } from "../utils/customActionGroups";

interface ActionGroupFieldProps {
  actionName: string;
  /** "" when the action is ungrouped. */
  savedGroup: string;
  groupNames: string[];
  disabled: boolean;
  /** `null` clears the group. Resolves to false when the save failed. */
  onSaveGroup: (group: string | null) => Promise<boolean>;
}

export function ActionGroupField({
  actionName,
  savedGroup,
  groupNames,
  disabled,
  onSaveGroup,
}: ActionGroupFieldProps): JSX.Element {
  const { t } = useTranslation();
  // React 18 ids contain ":", which breaks `#id` selectors (happy-dom resolves `list` with one).
  const datalistId = `group-options-${useId().replace(/:/g, "")}`;
  const [draft, setDraft] = useState(savedGroup);
  // Escape blurs right away, before React re-renders the reverted draft, so the
  // blur handler would still see the typed value; this flag makes that blur skip the save.
  const skipNextBlurSaveRef = useRef(false);

  useEffect(() => {
    setDraft(savedGroup);
  }, [savedGroup]);

  return (
    <label className="field-block inline-alias-field inline-group-field">
      <span className="label-caption">{t.customActions.groups.fieldLabel}</span>
      <input
        className="group-input"
        list={datalistId}
        value={draft}
        placeholder={t.customActions.groups.placeholder}
        disabled={disabled}
        aria-label={`${t.customActions.groups.fieldLabel} ${actionName}`}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={(event) => {
          const typedValue = event.currentTarget.value;
          if (skipNextBlurSaveRef.current) {
            return;
          }
          void (async () => {
            const resolvedGroup = resolveGroupName(typedValue, groupNames);
            if (resolvedGroup === savedGroup) {
              setDraft(savedGroup);
              return;
            }

            const didSaveGroup = await onSaveGroup(resolvedGroup || null);
            if (didSaveGroup) {
              setDraft(resolvedGroup);
            }
          })();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.currentTarget.blur();
            return;
          }

          if (event.key === "Escape") {
            skipNextBlurSaveRef.current = true;
            setDraft(savedGroup);
            // blur() dispatches the blur event synchronously, so the flag covers only that event.
            event.currentTarget.blur();
            skipNextBlurSaveRef.current = false;
          }
        }}
      />
      <datalist id={datalistId}>
        {groupNames.map((groupName) => (
          <option key={groupName} value={groupName} />
        ))}
      </datalist>
    </label>
  );
}
