import { describe, expect, it } from "vitest";
import { getDefaultShell, isWindowsPlatform } from "./platform";

describe("platform", () => {
  it("treats win32 and an unknown platform as Windows", () => {
    expect(isWindowsPlatform("win32")).toBe(true);
    expect(isWindowsPlatform(undefined)).toBe(true);
    expect(isWindowsPlatform("linux")).toBe(false);
  });

  it("gives the default shell per platform", () => {
    expect(getDefaultShell("win32")).toBe("powershell.exe");
    expect(getDefaultShell(undefined)).toBe("powershell.exe");
    expect(getDefaultShell("linux")).toBe("/bin/bash");
  });
});
