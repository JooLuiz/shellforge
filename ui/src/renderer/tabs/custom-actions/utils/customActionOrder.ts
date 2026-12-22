import type { CustomActionUiConfig } from "../../../../shared/types";

/**
 * Moves favorite actions to the top. Both groups keep their input order,
 * so an already sorted list stays sorted within each group.
 */
export function sortCustomActionNames(
  actionNames: string[],
  customActions: Record<string, CustomActionUiConfig>,
): string[] {
  const favoriteNames: string[] = [];
  const otherNames: string[] = [];
  actionNames.forEach((actionName) => {
    if (customActions[actionName]?.favorite === true) {
      favoriteNames.push(actionName);
      return;
    }
    otherNames.push(actionName);
  });
  return [...favoriteNames, ...otherNames];
}
