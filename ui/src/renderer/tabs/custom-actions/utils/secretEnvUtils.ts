import type { ActionConfig, ActionStep } from "../../../../shared/types";

// Mirrors commands/action-runner/templateDefault.js TEMPLATE_REGEX (env scope only); an optional
// "?? default" ({{env.PORT ?? 8080}}) is not part of the name.
const ENV_TOKEN_REGEX = /\{\{\s*env\.([^}?]+?)\s*(?:\?\?[^}]*)?\}\}/g;

/**
 * Comparison key for env names. Windows env names are case-insensitive and the runner matches
 * secretEnv names that way (commands/action-runner/secretRegistry.js normalizeEnvName).
 */
export function toEnvNameKey(envName: string): string {
  return envName.trim().toLowerCase();
}

/**
 * Unique env variable names referenced as {{env.NAME}} anywhere in the steps, in first-seen
 * order. Names differing only in case count once, keeping the first spelling.
 */
export function collectEnvNames(steps: ActionStep[]): string[] {
  const serializedSteps = JSON.stringify(steps);
  const envNamesByKey = new Map<string, string>();

  for (const match of serializedSteps.matchAll(ENV_TOKEN_REGEX)) {
    const envName = match[1]?.trim();
    if (envName && !envNamesByKey.has(toEnvNameKey(envName))) {
      envNamesByKey.set(toEnvNameKey(envName), envName);
    }
  }

  return [...envNamesByKey.values()];
}

/** Used env names not already covered by the secretEnv list (compared case-insensitively). */
export function filterUnlistedEnvNames(
  usedEnvNames: string[],
  listedEnvNames: string[],
): string[] {
  const listedKeys = new Set(listedEnvNames.map(toEnvNameKey));
  return usedEnvNames.filter((envName) => !listedKeys.has(toEnvNameKey(envName)));
}

/** null = no secretEnv key (mask every env value); an array = mask only those names. */
export function readSecretEnv(actionConfig: ActionConfig): string[] | null {
  const secretEnv = actionConfig.secretEnv;
  if (!Array.isArray(secretEnv)) {
    return null;
  }
  return secretEnv.map((envName) => String(envName));
}

/** Mirrors the runner rule (array of non-empty names) and also rejects duplicates, ignoring case. */
export function validateSecretEnv(secretEnv: unknown): string | null {
  if (secretEnv === undefined) {
    return null;
  }

  if (!Array.isArray(secretEnv)) {
    return "must be a list of env variable names";
  }

  const hasEmptyName = secretEnv.some(
    (envName) => typeof envName !== "string" || envName.trim().length === 0,
  );
  if (hasEmptyName) {
    return "env variable names cannot be empty";
  }

  const envNameKeys = secretEnv.map((envName: string) => toEnvNameKey(envName));
  if (new Set(envNameKeys).size !== envNameKeys.length) {
    return "env variable names must be unique";
  }

  return null;
}

/**
 * Returns a copy of the config with secretEnv set (names trimmed; the runner trims them and, on
 * Windows, matches them case-insensitively); null removes the key. Empty entries are kept so
 * validation can flag them.
 */
export function applySecretEnv(
  actionConfig: ActionConfig,
  envNames: string[] | null,
): ActionConfig {
  const nextActionConfig = { ...actionConfig };
  if (envNames === null) {
    delete nextActionConfig.secretEnv;
  } else {
    nextActionConfig.secretEnv = envNames.map((envName) => envName.trim());
  }
  return nextActionConfig;
}

/** Short text for the collapsed Action settings summary. */
export function formatSecretEnvSummary(secretEnv: string[] | null): string {
  if (secretEnv === null) {
    return "all env values";
  }
  if (secretEnv.length === 0) {
    return "no env values";
  }
  return secretEnv.length === 1 ? "1 env var" : `${secretEnv.length} env vars`;
}
