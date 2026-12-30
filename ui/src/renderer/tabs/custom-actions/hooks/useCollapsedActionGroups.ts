import { useCallback, useEffect, useState } from "react";

/** JSON string[] of collapsed group keys. Kept out of config.json so toggling never syncs $PROFILE. */
export const COLLAPSED_GROUPS_STORAGE_KEY = "shellforge.customActions.collapsedGroups";

export function readCollapsedGroups(): string[] {
  if (typeof localStorage === "undefined") {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(COLLAPSED_GROUPS_STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === "string")
      : [];
  } catch {
    // Corrupt storage only loses cosmetic state: every group shows expanded.
    return [];
  }
}

function writeCollapsedGroups(groupKeys: string[]): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(COLLAPSED_GROUPS_STORAGE_KEY, JSON.stringify(groupKeys));
  } catch {
    // Storage can be full or blocked; collapse state is cosmetic, so keep it in memory only.
  }
}

export interface CollapsedActionGroups {
  isCollapsed: (groupKey: string) => boolean;
  toggle: (groupKey: string) => void;
  expand: (groupKey: string) => void;
}

/**
 * Collapse state of the Custom Actions groups, persisted in localStorage.
 * Keys not in `knownGroupKeys` are ignored and pruned, so a recreated group starts expanded.
 */
export function useCollapsedActionGroups(knownGroupKeys: string[]): CollapsedActionGroups {
  const [collapsedKeys, setCollapsedKeys] = useState<string[]>(readCollapsedGroups);

  useEffect(() => {
    setCollapsedKeys((previousKeys) => {
      const nextKeys = previousKeys.filter((groupKey) => knownGroupKeys.includes(groupKey));
      return nextKeys.length === previousKeys.length ? previousKeys : nextKeys;
    });
  }, [knownGroupKeys]);

  useEffect(() => {
    writeCollapsedGroups(collapsedKeys);
  }, [collapsedKeys]);

  const toggle = useCallback((groupKey: string) => {
    setCollapsedKeys((previousKeys) =>
      previousKeys.includes(groupKey)
        ? previousKeys.filter((key) => key !== groupKey)
        : [...previousKeys, groupKey],
    );
  }, []);

  const expand = useCallback((groupKey: string) => {
    setCollapsedKeys((previousKeys) =>
      previousKeys.includes(groupKey)
        ? previousKeys.filter((key) => key !== groupKey)
        : previousKeys,
    );
  }, []);

  const isCollapsed = (groupKey: string): boolean =>
    collapsedKeys.includes(groupKey) && knownGroupKeys.includes(groupKey);

  return { isCollapsed, toggle, expand };
}
