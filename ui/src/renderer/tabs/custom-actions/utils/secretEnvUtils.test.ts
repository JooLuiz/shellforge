import { describe, expect, it } from "vitest";
import type { ActionStep } from "../../../../shared/types";
import {
  applySecretEnv,
  collectEnvNames,
  formatSecretEnvSummary,
  readSecretEnv,
  validateSecretEnv,
} from "./secretEnvUtils";

describe("collectEnvNames", () => {
  it("collects unique env names from nested steps and object fields", () => {
    const steps: ActionStep[] = [
      { action: "shell", command: "echo {{env.USERNAME}}", env: { TOKEN: "{{ env.JIRA_TOKEN }}" } },
      {
        action: "ifElse",
        then: [{ action: "apiRequest", url: "https://x/{{env.USERNAME}}" }],
      },
    ];

    expect(collectEnvNames(steps)).toEqual(["USERNAME", "JIRA_TOKEN"]);
  });

  it("ignores context tokens", () => {
    const steps: ActionStep[] = [{ action: "shell", command: "echo {{context.value}}" }];

    expect(collectEnvNames(steps)).toEqual([]);
  });
});

describe("readSecretEnv", () => {
  it("returns null when the key is missing", () => {
    expect(readSecretEnv({ steps: [] })).toBeNull();
  });

  it("returns the list, including an empty one", () => {
    expect(readSecretEnv({ secretEnv: ["A"] })).toEqual(["A"]);
    expect(readSecretEnv({ secretEnv: [] })).toEqual([]);
  });
});

describe("validateSecretEnv", () => {
  it("accepts a missing key, an empty list and a list of names", () => {
    expect(validateSecretEnv(undefined)).toBeNull();
    expect(validateSecretEnv([])).toBeNull();
    expect(validateSecretEnv(["A", "B"])).toBeNull();
  });

  it("rejects non-arrays, empty names and duplicates", () => {
    expect(validateSecretEnv("A")).not.toBeNull();
    expect(validateSecretEnv(["A", " "])).not.toBeNull();
    expect(validateSecretEnv(["A", "A"])).not.toBeNull();
  });
});

describe("applySecretEnv", () => {
  it("sets the list without mutating the input", () => {
    const actionConfig = { steps: [] };
    const nextActionConfig = applySecretEnv(actionConfig, ["A"]);

    expect(nextActionConfig.secretEnv).toEqual(["A"]);
    expect(actionConfig).toEqual({ steps: [] });
  });

  it("trims names and keeps empty entries for validation", () => {
    expect(applySecretEnv({ steps: [] }, [" JIRA_TOKEN ", ""]).secretEnv).toEqual([
      "JIRA_TOKEN",
      "",
    ]);
  });

  it("keeps an empty list and removes the key for null", () => {
    expect(applySecretEnv({ steps: [] }, []).secretEnv).toEqual([]);
    expect("secretEnv" in applySecretEnv({ secretEnv: ["A"] }, null)).toBe(false);
  });
});

describe("formatSecretEnvSummary", () => {
  it("describes each masking mode", () => {
    expect(formatSecretEnvSummary(null)).toBe("all env values");
    expect(formatSecretEnvSummary([])).toBe("no env values");
    expect(formatSecretEnvSummary(["A"])).toBe("1 env var");
    expect(formatSecretEnvSummary(["A", "B"])).toBe("2 env vars");
  });
});
