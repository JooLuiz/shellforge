import { describe, expect, it } from "vitest";
import type { ActionSettingsInput } from "./actionSettingsUtils";
import { getActionSettingsState, readBrowserProfileValue } from "./actionSettingsUtils";

function createInput(overrides: Partial<ActionSettingsInput> = {}): ActionSettingsInput {
  return {
    browserProfile: "",
    draftFieldValidationState: {},
    hasBrowserSteps: false,
    secretEnv: null,
    usedEnvNames: [],
    ...overrides,
  };
}

describe("getActionSettingsState", () => {
  it("reports no settings and an empty summary when nothing applies", () => {
    const state = getActionSettingsState(createInput());

    expect(state.hasAnySetting).toBe(false);
    expect(state.summary).toBe("");
    expect(state.hasError).toBe(false);
  });

  it("shows masking when env names are used or a secretEnv list exists", () => {
    expect(getActionSettingsState(createInput({ usedEnvNames: ["A"] })).showsMasking).toBe(true);
    expect(getActionSettingsState(createInput({ secretEnv: [] })).showsMasking).toBe(true);
  });

  it("builds the summary from each applicable setting", () => {
    const state = getActionSettingsState(
      createInput({ hasBrowserSteps: true, browserProfile: "work", secretEnv: ["A"] }),
    );

    expect(state.summary).toBe("Profile: work · Masking: 1 env var");
  });

  it("uses 'none' for an empty browser profile", () => {
    const state = getActionSettingsState(createInput({ hasBrowserSteps: true }));

    expect(state.summary).toBe("Profile: none");
  });

  it("reports a setting's error", () => {
    const secretEnvError = { secretEnv: "error" as const };

    expect(
      getActionSettingsState(
        createInput({ secretEnv: ["A", "a"], draftFieldValidationState: secretEnvError }),
      ).hasError,
    ).toBe(true);
  });

  it("keeps an invalid browser profile visible after the browser steps are removed", () => {
    const state = getActionSettingsState(
      createInput({ draftFieldValidationState: { browserProfile: "error" } }),
    );

    expect(state.showsBrowserProfile).toBe(true);
    expect(state.hasAnySetting).toBe(true);
    expect(state.hasError).toBe(true);
  });

  it("keeps a browser profile with a value visible without browser steps", () => {
    const state = getActionSettingsState(createInput({ browserProfile: "work" }));

    expect(state.showsBrowserProfile).toBe(true);
    expect(state.summary).toBe("Profile: work");
  });

  it("keeps an invalid (non-list) secretEnv visible without {{env.*}} use", () => {
    const state = getActionSettingsState(
      createInput({ draftFieldValidationState: { secretEnv: "error" } }),
    );

    expect(state.showsMasking).toBe(true);
    expect(state.hasError).toBe(true);
  });
});

describe("readBrowserProfileValue", () => {
  it("returns the profile string or an empty string", () => {
    expect(
      readBrowserProfileValue({
        actionName: "A",
        actionConfig: { browserProfile: "work" },
        customActionUi: { availableOnCLI: false, favorite: false, aliases: [] },
      }),
    ).toBe("work");
    expect(
      readBrowserProfileValue({
        actionName: "A",
        actionConfig: {},
        customActionUi: { availableOnCLI: false, favorite: false, aliases: [] },
      }),
    ).toBe("");
  });
});
