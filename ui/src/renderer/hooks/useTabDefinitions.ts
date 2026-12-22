import { useMemo } from "react";
import { useTranslation } from "../i18n";

export type TabId = "predefined" | "custom" | "scheduled";

export interface TabDefinition {
  id: TabId;
  label: string;
  title: string;
  description: string;
}

/** The app's tabs with their translated labels, plus the active one (first tab as fallback). */
export function useTabDefinitions(activeTab: TabId): {
  tabDefinitions: TabDefinition[];
  activeTabDefinition: TabDefinition;
} {
  const { t } = useTranslation();

  const tabDefinitions = useMemo<TabDefinition[]>(
    () => [
      {
        id: "predefined",
        label: t.tabs.predefined,
        title: t.tabs.predefinedTitle,
        description: t.tabs.predefinedDescription,
      },
      {
        id: "custom",
        label: t.tabs.custom,
        title: t.tabs.customTitle,
        description: t.tabs.customDescription,
      },
      {
        id: "scheduled",
        label: t.tabs.scheduled,
        title: t.tabs.scheduledTitle,
        description: t.tabs.scheduledDescription,
      },
    ],
    [t],
  );

  const activeTabDefinition = useMemo(
    () => tabDefinitions.find((tab) => tab.id === activeTab) ?? tabDefinitions[0],
    [activeTab, tabDefinitions],
  );

  return { tabDefinitions, activeTabDefinition };
}
