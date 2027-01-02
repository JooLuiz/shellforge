/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../../i18n";
import { CustomActionGroupSection } from "./CustomActionGroupSection";

function renderSection(props: { groupName: string | null; isExpanded: boolean }) {
  const onToggle = vi.fn();
  const view = render(
    <I18nProvider>
      <CustomActionGroupSection
        groupName={props.groupName}
        actionCount={3}
        isExpanded={props.isExpanded}
        onToggle={onToggle}
      >
        <p>row content</p>
      </CustomActionGroupSection>
    </I18nProvider>,
  );
  const header = screen.getByRole("button");
  const body = view.container.querySelector(".action-group-body") as HTMLElement;
  return { header, body, onToggle };
}

describe("CustomActionGroupSection", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders an expanded header that controls its body", () => {
    const { header, body } = renderSection({ groupName: "Infra", isExpanded: true });

    expect(header.tagName).toBe("BUTTON");
    expect(header.getAttribute("aria-expanded")).toBe("true");
    expect(header.getAttribute("aria-controls")).toBe(body.id);
    expect(body.id).toBeTruthy();
    expect(header.getAttribute("title")).toBe("Collapse group");
    expect(header.textContent).toContain("Infra");
    expect(body.hidden).toBe(false);
    expect(screen.getByText("row content")).toBeTruthy();
  });

  it("hides the body when collapsed and keeps it in the DOM", () => {
    const { header, body } = renderSection({ groupName: "Infra", isExpanded: false });

    expect(header.getAttribute("aria-expanded")).toBe("false");
    expect(header.getAttribute("title")).toBe("Expand group");
    expect(body.hasAttribute("hidden")).toBe(true);
  });

  it("calls onToggle when the header is clicked", () => {
    const { header, onToggle } = renderSection({ groupName: "Infra", isExpanded: true });

    fireEvent.click(header);

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("labels the ungrouped section and the action count", () => {
    renderSection({ groupName: null, isExpanded: true });

    expect(screen.getByText("Ungrouped")).toBeTruthy();
    const badge = screen.getByLabelText("Actions: 3");
    expect(badge.textContent).toBe("3");
    expect(badge.getAttribute("title")).toBe("Actions: 3");
  });
});
