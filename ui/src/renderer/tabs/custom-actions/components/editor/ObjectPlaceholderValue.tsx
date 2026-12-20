interface ObjectPlaceholderValueProps {
  label: string;
  value: string;
  onSwitchToFields: () => void;
}

/**
 * An object field set by one text value (e.g. apiRequest `form: "{{context.oauthForm}}"`). It is
 * shown read-only so it is never lost; switching to fields asks first because it drops the value.
 */
export function ObjectPlaceholderValue({
  label,
  value,
  onSwitchToFields,
}: ObjectPlaceholderValueProps): JSX.Element {
  const handleSwitch = (): void => {
    const confirmed = window.confirm(
      `${label} is set by "${value}". Switching to fields removes this value. Continue?`,
    );
    if (confirmed) {
      onSwitchToFields();
    }
  };

  return (
    <div className="object-editor">
      <input value={value} readOnly aria-label={`${label} value`} />
      <p className="status-text">
        Set by a placeholder: its fields are read when the step runs.
      </p>
      <button type="button" className="button button-blue" onClick={handleSwitch}>
        Use fields instead
      </button>
    </div>
  );
}
