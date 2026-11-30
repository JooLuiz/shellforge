import type { ActionConfig, ActionStep } from "../../../../shared/types";

// Mirrors commands/action-runner/interpolateContext.js TEMPLATE_REGEX (env scope only).
const ENV_TOKEN_REGEX = /\{\{\s*env\.([^}]+?)\s*\}\}/g;

/** Unique env variable names referenced as {{env.NAME}} anywhere in the steps, in first-seen order. */
export function collectEnvNames(steps: ActionStep[]): string[] {
  const serializedSteps = JSON.stringify(steps);
  const envNames = new Set<string>();

  for (const match of serializedSteps.matchAll(ENV_TOKEN_REGEX)) {
    const envName = match[1]?.trim();
    if (envName) {
      envNames.add(envName);
    }
  }

  return [...envNames];
}

/** null = no secretEnv key (mask every env value); an array = mask only those names. */
export function readSecretEnv(actionConfig: ActionConfig): string[] | null {
  const secretEnv = actionConfig.secretEnv;
  if (!Array.isArray(secretEnv)) {
    return null;
  }
  return secretEnv.map((envName) => String(envName));
}

/** Mirrors the runner rule (array of non-empty names) and also rejects duplicates. */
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

  const trimmedNames = secretEnv.map((envName: string) => envName.trim());
  if (new Set(trimmedNames).size !== trimmedNames.length) {
    return "env variable names must be unique";
  }

  return null;
}

/**
 * Returns a copy of the config with secretEnv set (names trimmed, as the runner matches them
 * exactly); null removes the key. Empty entries are kept so validation can flag them.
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
