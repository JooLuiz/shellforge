import { useId, type ReactNode } from "react";
import { formatMessage } from "../../../../shared/i18n";
import { useTranslation } from "../../../i18n";

interface CustomActionGroupSectionProps {
  /** `null` renders the ungrouped section. */
  groupName: string | null;
  actionCount: number;
  isExpanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}

export function CustomActionGroupSection({
  groupName,
  actionCount,
  isExpanded,
  onToggle,
  children,
}: CustomActionGroupSectionProps): JSX.Element {
  const { t } = useTranslation();
  const copy = t.customActions.groups;
  const bodyId = useId();
  const countLabel = formatMessage(copy.count, { count: String(actionCount) });
  return (
    <section className="action-group">
      <button
        type="button"
        className="action-group-header"
        aria-expanded={isExpanded}
        aria-controls={bodyId}
        title={isExpanded ? copy.collapse : copy.expand}
        onClick={onToggle}
      >
        <span className="action-group-chevron" aria-hidden="true">
          ▾
        </span>
        <span className="action-group-name">{groupName ?? copy.ungrouped}</span>
        <span className="action-group-count" aria-label={countLabel} title={countLabel}>
          {actionCount}
        </span>
      </button>
      {/* Kept in the DOM while collapsed so aria-controls always resolves. */}
      <div id={bodyId} className="action-group-body" hidden={!isExpanded}>
        {children}
      </div>
    </section>
  );
}
