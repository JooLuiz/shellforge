/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { StepPath } from "../../../../shared/types";
import { useActionSettingsView } from "./useActionSettingsView";

const FIRST_STEP_PATH: StepPath = [{ arrayKey: "steps", stepIndex: 0 }];

function renderSettingsView(initialPath: StepPath | null) {
  return renderHook(() => {
    const [selectedStepPath, setSelectedStepPath] = useState<StepPath | null>(initialPath);
    const view = useActionSettingsView({ selectedStepPath, setSelectedStepPath });
    return { ...view, selectedStepPath, setSelectedStepPath };
  });
}

describe("useActionSettingsView", () => {
  it("opens the settings and clears the selected step", () => {
    const { result } = renderSettingsView(FIRST_STEP_PATH);

    act(() => result.current.toggleSettings());

    expect(result.current.isSettingsOpen).toBe(true);
    expect(result.current.selectedStepPath).toBeNull();
  });

  it("closes on a second toggle and leaves no step selected", () => {
    const { result } = renderSettingsView(null);

    act(() => result.current.toggleSettings());
    act(() => result.current.toggleSettings());

    expect(result.current.isSettingsOpen).toBe(false);
    expect(result.current.selectedStepPath).toBeNull();
  });

  it("closes when a step gets selected", () => {
    const { result } = renderSettingsView(null);

    act(() => result.current.toggleSettings());
    act(() => result.current.setSelectedStepPath(FIRST_STEP_PATH));

    expect(result.current.isSettingsOpen).toBe(false);
  });

  it("stays open when the selection is cleared", () => {
    const { result } = renderSettingsView(null);

    act(() => result.current.toggleSettings());
    act(() => result.current.setSelectedStepPath(null));

    expect(result.current.isSettingsOpen).toBe(true);
  });
});
