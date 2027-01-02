/**
 * @vitest-environment happy-dom
 */
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { I18nProvider } from "../i18n";
import { getDefaultTabId, useTabDefinitions } from "./useTabDefinitions";

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return <I18nProvider>{children}</I18nProvider>;
}

describe("useTabDefinitions", () => {
  it("lists the three tabs and resolves the active one", () => {
    localStorage.setItem("shell-forge-locale", "en");
    const { result } = renderHook(() => useTabDefinitions("scheduled"), { wrapper });

    expect(result.current.tabDefinitions.map((tab) => tab.id)).toEqual(["predefined", "custom", "scheduled"]);
    expect(result.current.activeTabDefinition.id).toBe("scheduled");
    expect(result.current.activeTabDefinition.label).toBeTruthy();
  });

  it("falls back to the first tab for an unknown id", () => {
    const { result } = renderHook(() => useTabDefinitions("other" as never), { wrapper });

    expect(result.current.activeTabDefinition.id).toBe("predefined");
  });

  it("keeps all three tabs on win32", () => {
    const { result } = renderHook(() => useTabDefinitions("custom", "win32"), { wrapper });

    expect(result.current.tabDefinitions.map((tab) => tab.id)).toEqual(["predefined", "custom", "scheduled"]);
  });

  it("shows only Custom Actions on Linux, also for a Windows-only active tab", () => {
    const { result } = renderHook(() => useTabDefinitions("predefined", "linux"), { wrapper });

    expect(result.current.tabDefinitions.map((tab) => tab.id)).toEqual(["custom"]);
    expect(result.current.activeTabDefinition.id).toBe("custom");
  });

  it("opens on Predefined Commands on Windows and on Custom Actions elsewhere", () => {
    expect(getDefaultTabId("win32")).toBe("predefined");
    expect(getDefaultTabId("linux")).toBe("custom");
  });
});
