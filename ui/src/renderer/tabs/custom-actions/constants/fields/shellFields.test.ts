import { afterEach, describe, expect, it, vi } from "vitest";
import { integrationStepFields } from "./integrationFields";
import { shellStepFields } from "./shellFields";

function shellField() {
  const definition = shellStepFields.find((candidate) => candidate.key === "shell");
  if (!definition) {
    throw new Error("shell field missing");
  }
  return definition;
}

describe("shellStepFields", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is the shell step's field list", () => {
    expect(integrationStepFields.shell).toBe(shellStepFields);
  });

  it("has a plain shell field (no interpolation, so the placeholder shows)", () => {
    expect(shellField().type).toBe("string");
    expect(shellField().supportsInterpolation).toBeUndefined();
    expect(shellField().removeWhenEmpty).toBe(true);
  });

  it("shows the platform default shell as the placeholder", () => {
    vi.stubGlobal("window", { api: { platform: "linux" } });
    expect(shellField().placeholder).toBe("/bin/bash");

    vi.stubGlobal("window", { api: { platform: "win32" } });
    expect(shellField().placeholder).toBe("powershell.exe");
  });
});
