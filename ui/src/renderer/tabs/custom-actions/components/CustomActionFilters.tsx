import { useTranslation } from "../../../i18n";
import type { CustomActionCliFilter } from "../utils/customActionCliFilter";

interface CustomActionFiltersProps {
  activeFilter: CustomActionCliFilter;
  onFilterChange: (nextFilter: CustomActionCliFilter) => void;
}

const FILTER_OPTIONS: Array<{
  id: CustomActionCliFilter;
  labelKey: "all" | "cliOnly" | "notCli";
}> = [
  { id: "all", labelKey: "all" },
  { id: "cli", labelKey: "cliOnly" },
  { id: "not-cli", labelKey: "notCli" },
];

export function CustomActionFilters({
  activeFilter,
  onFilterChange,
}: CustomActionFiltersProps): JSX.Element {
  const { t } = useTranslation();
  return (
    <div
      className="filter-chip-row"
      role="toolbar"
      aria-label={t.customActions.filters.toolbarLabel}
    >
      {FILTER_OPTIONS.map((filterOption) => {
        const isActive = activeFilter === filterOption.id;
        return (
          <button
            key={filterOption.id}
            type="button"
            className={isActive ? "filter-chip active" : "filter-chip"}
            aria-pressed={isActive}
            onClick={() => onFilterChange(filterOption.id)}
          >
            {t.customActions.filters[filterOption.labelKey]}
          </button>
        );
      })}
    </div>
  );
}
