import { describe, expect, it } from "vitest";
import { mapScheduledTaskToggleErrorMessage } from "./scheduledTaskToggleErrors";

const messages = {
  adminRequiredErrorMessage: "admin",
  invalidActionNameMessage: "invalid name",
  toggleFailedMessage: "toggle failed",
  toggleRegistrationFailedMessage: "registration failed",
  stillRegisteredMessage: "still registered",
};

describe("mapScheduledTaskToggleErrorMessage fallbacks", () => {
  it("maps empty action name errors", () => {
    expect(mapScheduledTaskToggleErrorMessage("Error: Action name cannot be empty.", messages)).toBe(
      "invalid name",
    );
  });

  it("maps enable and disable failures", () => {
    expect(mapScheduledTaskToggleErrorMessage("Failed to enable scheduled task: x", messages)).toBe(
      "toggle failed",
    );
    expect(mapScheduledTaskToggleErrorMessage("Failed to disable scheduled task: y", messages)).toBe(
      "toggle failed",
    );
  });

  it("only maps toggle failures at the start of the message", () => {
    expect(
      mapScheduledTaskToggleErrorMessage("Error: Failed to enable scheduled task", messages),
    ).toBe("Error: Failed to enable scheduled task");
  });

  it("returns unknown errors unchanged", () => {
    expect(mapScheduledTaskToggleErrorMessage("Something else broke", messages)).toBe(
      "Something else broke",
    );
  });
});
