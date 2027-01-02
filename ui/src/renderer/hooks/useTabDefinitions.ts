import { useMemo } from "react";
import { isWindowsPlatform } from "../../shared/platform";
import { useTranslation } from "../i18n";
import { getRendererPlatform } from "./appPlatform";

export type TabId = "predefined" | "custom" | "scheduled";

export interface TabDefinition {
  id: TabId;
  label: string;
  title: string;
  description: string;
}

/** The tab the app opens on: Predefined Commands on Windows, else Custom Actions (the only tab). */
export function getDefaultTabId(platform: string): TabId {
  return isWindowsPlatform(platform) ? "predefined" : "custom";
}

/**
 * The app's tabs with their translated labels, plus the active one (first tab as fallback).
 * Predefined Commands and Scheduled Tasks depend on Windows, so elsewhere only Custom Actions is shown.
 */
export function useTabDefinitions(
  activeTab: TabId,
  platform: string = getRendererPlatform(),
): {
  tabDefinitions: TabDefinition[];
  activeTabDefinition: TabDefinition;
} {
  const { t } = useTranslation();

  const tabDefinitions = useMemo<TabDefinition[]>(() => {
    const allTabs: TabDefinition[] = [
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
    ];
    return isWindowsPlatform(platform) ? allTabs : allTabs.filter((tab) => tab.id === "custom");
  }, [t, platform]);

  const activeTabDefinition = useMemo(
    () => tabDefinitions.find((tab) => tab.id === activeTab) ?? tabDefinitions[0],
    [activeTab, tabDefinitions],
  );

  return { tabDefinitions, activeTabDefinition };
}
