import type { CustomActionUiConfig } from "../../../../shared/types";
import { sortCustomActionNames } from "./customActionOrder";

/** Key of the ungrouped section. Real groups are never blank, so it cannot collide. */
export const UNGROUPED_GROUP_KEY = "";

export interface CustomActionGroup {
  /** `null` means ungrouped. */
  groupName: string | null;
  actionNames: string[];
}

export function compareGroupNames(leftName: string, rightName: string): number {
  return leftName.localeCompare(rightName, undefined, { sensitivity: "base" });
}

function readGroupName(customActionUi: CustomActionUiConfig | undefined): string {
  return customActionUi?.group?.trim() ?? "";
}

/** Distinct group names used by any action, sorted alphabetically ignoring case. */
export function listGroupNames(customActions: Record<string, CustomActionUiConfig>): string[] {
  const groupNames = Object.values(customActions)
    .map(readGroupName)
    .filter((groupName) => groupName.length > 0);
  return Array.from(new Set(groupNames)).sort(compareGroupNames);
}

/**
 * Trims the input and reuses the spelling of an existing group that matches
 * ignoring case. Returns "" for blank input (ungrouped).
 */
export function resolveGroupName(input: string, existingNames: string[]): string {
  const trimmedInput = input.trim();
  if (!trimmedInput) {
    return "";
  }
  const lowerInput = trimmedInput.toLowerCase();
  return existingNames.find((name) => name.toLowerCase() === lowerInput) ?? trimmedInput;
}

/**
 * Buckets the names by group: groups in alphabetical order, ungrouped last,
 * favorites first inside each group. Groups without names are not returned.
 */
export function groupCustomActionNames(
  actionNames: string[],
  customActions: Record<string, CustomActionUiConfig>,
): CustomActionGroup[] {
  const namesByGroup = new Map<string, string[]>();
  actionNames.forEach((actionName) => {
    const groupKey = readGroupName(customActions[actionName]);
    const bucket = namesByGroup.get(groupKey);
    if (bucket) {
      bucket.push(actionName);
      return;
    }
    namesByGroup.set(groupKey, [actionName]);
  });

  const orderedBuckets = Array.from(namesByGroup.entries())
    .filter(([groupKey]) => groupKey !== UNGROUPED_GROUP_KEY)
    .sort(([leftKey], [rightKey]) => compareGroupNames(leftKey, rightKey));
  const ungroupedNames = namesByGroup.get(UNGROUPED_GROUP_KEY);
  if (ungroupedNames) {
    orderedBuckets.push([UNGROUPED_GROUP_KEY, ungroupedNames]);
  }

  return orderedBuckets.map(([groupKey, bucketNames]) => ({
    groupName: groupKey === UNGROUPED_GROUP_KEY ? null : groupKey,
    actionNames: sortCustomActionNames(bucketNames, customActions),
  }));
}
