/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../../i18n";
import { ActionGroupField } from "./ActionGroupField";

interface FieldProps {
  savedGroup?: string;
  groupNames?: string[];
  disabled?: boolean;
  saveResult?: boolean;
}

function fieldElement(props: FieldProps, onSaveGroup: (group: string | null) => Promise<boolean>) {
  return (
    <I18nProvider>
      <ActionGroupField
        actionName="deploy"
        savedGroup={props.savedGroup ?? ""}
        groupNames={props.groupNames ?? []}
        disabled={props.disabled ?? false}
        onSaveGroup={onSaveGroup}
      />
    </I18nProvider>
  );
}

function renderField(props: FieldProps = {}) {
  const onSaveGroup = vi.fn(async () => props.saveResult ?? true);
  const view = render(fieldElement(props, onSaveGroup));
  const input = screen.getByLabelText("Group deploy") as HTMLInputElement;
  return { ...view, input, onSaveGroup };
}

describe("ActionGroupField", () => {
  afterEach(() => {
    cleanup();
  });

  it("suggests the existing groups through a datalist", () => {
    const { container, input } = renderField({ groupNames: ["Infra", "ODP"] });
    const datalist = container.querySelector("datalist");

    expect(datalist?.id).toBeTruthy();
    expect(input.getAttribute("list")).toBe(datalist?.id);
    expect(Array.from(datalist?.querySelectorAll("option") ?? []).map((o) => o.value)).toEqual([
      "Infra",
      "ODP",
    ]);
    expect(input.placeholder).toBe("No group");
  });

  it("saves the existing spelling of a group typed in another case", async () => {
    const { input, onSaveGroup } = renderField({ groupNames: ["ODP"] });

    fireEvent.change(input, { target: { value: " odp " } });
    fireEvent.blur(input);

    await waitFor(() => expect(input.value).toBe("ODP"));
    expect(onSaveGroup).toHaveBeenCalledWith("ODP");
  });

  it("saves null when the group is cleared", async () => {
    const { input, onSaveGroup } = renderField({ savedGroup: "Infra", groupNames: ["Infra"] });

    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.blur(input);

    await waitFor(() => expect(onSaveGroup).toHaveBeenCalledWith(null));
    await waitFor(() => expect(input.value).toBe(""));
  });

  it("does not save an unchanged group and resets the draft", async () => {
    const { input, onSaveGroup } = renderField({ savedGroup: "Infra", groupNames: ["Infra"] });

    fireEvent.change(input, { target: { value: " infra " } });
    fireEvent.blur(input);

    await waitFor(() => expect(input.value).toBe("Infra"));
    expect(onSaveGroup).not.toHaveBeenCalled();
  });

  it("saves on Enter", async () => {
    const { input, onSaveGroup } = renderField();

    input.focus();
    fireEvent.change(input, { target: { value: "Docs" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => expect(onSaveGroup).toHaveBeenCalledWith("Docs"));
  });

  it("reverts on Escape without saving", async () => {
    const { input, onSaveGroup } = renderField({ savedGroup: "Infra" });

    input.focus();
    fireEvent.change(input, { target: { value: "Docs" } });
    fireEvent.keyDown(input, { key: "Escape" });

    await waitFor(() => expect(input.value).toBe("Infra"));
    expect(onSaveGroup).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "Docs" } });
    fireEvent.blur(input);
    await waitFor(() => expect(onSaveGroup).toHaveBeenCalledWith("Docs"));
  });

  it("ignores other keys", () => {
    const { input, onSaveGroup } = renderField();

    input.focus();
    fireEvent.keyDown(input, { key: "a" });

    expect(document.activeElement).toBe(input);
    expect(onSaveGroup).not.toHaveBeenCalled();
  });

  it("keeps the typed draft when the save fails", async () => {
    const { input, onSaveGroup } = renderField({ savedGroup: "Infra", saveResult: false });

    fireEvent.change(input, { target: { value: "Docs" } });
    await act(async () => {
      fireEvent.blur(input);
    });

    expect(onSaveGroup).toHaveBeenCalledWith("Docs");
    expect(input.value).toBe("Docs");
  });

  it("resyncs the draft when the saved group changes", () => {
    const { input, onSaveGroup, rerender } = renderField({ savedGroup: "Infra" });

    rerender(fieldElement({ savedGroup: "Docs" }, onSaveGroup));

    expect(input.value).toBe("Docs");
  });

  it("is disabled while the row is pending", () => {
    const { input } = renderField({ disabled: true });

    expect(input.disabled).toBe(true);
  });
});
