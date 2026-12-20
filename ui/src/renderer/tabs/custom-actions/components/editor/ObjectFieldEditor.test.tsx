// @vitest-environment happy-dom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ActionStep } from "../../../../../shared/types";
import type { StepUpdater } from "../../types";
import { ObjectFieldEditor } from "./ObjectFieldEditor";

function renderEditor(value: unknown, fieldKey = "form", allowsPlaceholder = true) {
  const updateSelectedStep = vi.fn<(updater: StepUpdater) => void>();
  render(
    <ObjectFieldEditor
      allowsPlaceholder={allowsPlaceholder}
      availableVariables={[]}
      fieldKey={fieldKey}
      label={fieldKey}
      value={value}
      updateSelectedStep={updateSelectedStep}
    />,
  );
  return updateSelectedStep;
}

const step: ActionStep = { action: "apiRequest", form: "{{context.oauthForm}}" };

describe("ObjectFieldEditor with a placeholder string", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the placeholder instead of an empty field list", () => {
    renderEditor("{{context.oauthForm}}");

    expect(screen.getByDisplayValue("{{context.oauthForm}}")).toBeTruthy();
    expect(screen.queryByText("Add Entry")).toBeNull();
  });

  it("keeps the placeholder when switching is not confirmed", () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const updateSelectedStep = renderEditor("{{context.oauthForm}}");

    fireEvent.click(screen.getByText("Use fields instead"));

    expect(updateSelectedStep).not.toHaveBeenCalled();
  });

  it("switches to an empty field list once confirmed", () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const updateSelectedStep = renderEditor("{{context.oauthForm}}");

    fireEvent.click(screen.getByText("Use fields instead"));

    const updater = updateSelectedStep.mock.calls[0][0];
    expect(updater(step)).toEqual({ action: "apiRequest", form: {} });
  });

  it("shows the field list for an object value", () => {
    renderEditor({});

    expect(screen.getByText("Add Entry")).toBeTruthy();
  });

  it("keeps the field list for fields that do not accept a placeholder", () => {
    renderEditor("{{context.headers}}", "headers", false);

    expect(screen.queryByText("Use fields instead")).toBeNull();
    expect(screen.queryByDisplayValue("{{context.headers}}")).toBeNull();
    expect(screen.getByText("Add Entry")).toBeTruthy();
  });
});
