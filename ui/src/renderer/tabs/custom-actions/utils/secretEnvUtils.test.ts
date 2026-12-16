import { describe, expect, it } from "vitest";
import type { ActionStep } from "../../../../shared/types";
import {
  applySecretEnv,
  collectEnvNames,
  filterUnlistedEnvNames,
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

  it("counts names differing only in case once, keeping the first spelling", () => {
    const steps: ActionStep[] = [
      { action: "shell", command: "echo {{env.SF_X}} {{env.sf_x}} {{env.Sf_X}}" },
    ];

    expect(collectEnvNames(steps)).toEqual(["SF_X"]);
  });

  it("ignores a ?? default when reading the env name", () => {
    const steps: ActionStep[] = [
      { action: "shell", command: "echo {{env.PORT ?? 8080}} {{ env.HOST??'localhost' }}" },
    ];

    expect(collectEnvNames(steps)).toEqual(["PORT", "HOST"]);
  });
});

describe("filterUnlistedEnvNames", () => {
  it("drops used names already listed in any case and keeps the rest", () => {
    expect(filterUnlistedEnvNames(["sf_cased", "SF_STAGE"], ["SF_CASED"])).toEqual(["SF_STAGE"]);
  });

  it("returns every used name when the list is empty", () => {
    expect(filterUnlistedEnvNames(["A", "B"], [])).toEqual(["A", "B"]);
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

  it("rejects names that differ only in case as duplicates", () => {
    expect(validateSecretEnv(["SF_X", "sf_x"])).toBe("env variable names must be unique");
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
