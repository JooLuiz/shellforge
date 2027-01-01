import { isWindowsRenderer } from "../hooks/appPlatform";
import type { TabId } from "../hooks/useTabDefinitions";
import { CustomActionFilters } from "../tabs/custom-actions/components/CustomActionFilters";
import type { CustomActionCliFilter } from "../tabs/custom-actions/utils/customActionCliFilter";
import { PredefinedCommandFilters } from "../tabs/predefined-commands/PredefinedCommandFilters";
import type { PredefinedCommandFilterCategory } from "../tabs/predefined-commands/predefinedCommandFilterUtils";

interface TabHeaderFiltersProps {
  activeTab: TabId;
  predefinedCategoryFilter: PredefinedCommandFilterCategory;
  onPredefinedCategoryFilterChange: (nextCategory: PredefinedCommandFilterCategory) => void;
  customActionCliFilter: CustomActionCliFilter;
  onCustomActionCliFilterChange: (nextFilter: CustomActionCliFilter) => void;
}

export function TabHeaderFilters({
  activeTab,
  predefinedCategoryFilter,
  onPredefinedCategoryFilterChange,
  customActionCliFilter,
  onCustomActionCliFilterChange,
}: TabHeaderFiltersProps): JSX.Element | null {
  if (activeTab === "predefined") {
    return (
      <div className="tab-header-filters">
        <PredefinedCommandFilters
          activeCategory={predefinedCategoryFilter}
          onCategoryChange={onPredefinedCategoryFilterChange}
        />
      </div>
    );
  }

  // The CLI filter chips belong to the Windows-only CLI integration.
  if (activeTab === "custom" && isWindowsRenderer()) {
    return (
      <div className="tab-header-filters">
        <CustomActionFilters
          activeFilter={customActionCliFilter}
          onFilterChange={onCustomActionCliFilterChange}
        />
      </div>
    );
  }

  return null;
}
