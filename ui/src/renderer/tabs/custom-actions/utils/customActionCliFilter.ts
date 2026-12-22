import type { CustomActionUiConfig } from "../../../../shared/types";

export type CustomActionCliFilter = "all" | "cli" | "not-cli";

/**
 * Keeps the actions that match the CLI availability filter, in input order.
 * An action without UI config counts as not available on the CLI.
 */
export function filterCustomActionNamesByCli(
  actionNames: string[],
  customActions: Record<string, CustomActionUiConfig>,
  cliFilter: CustomActionCliFilter,
): string[] {
  if (cliFilter === "all") {
    return actionNames;
  }

  const wantsAvailableOnCli = cliFilter === "cli";
  return actionNames.filter(
    (actionName) => (customActions[actionName]?.availableOnCLI === true) === wantsAvailableOnCli,
  );
}
