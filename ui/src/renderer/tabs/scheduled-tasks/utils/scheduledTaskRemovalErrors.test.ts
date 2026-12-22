import { describe, expect, it } from "vitest";
import {
  SCHEDULED_TASK_STILL_REGISTERED_ERROR,
  SCHEDULED_TASK_UNREGISTER_ADMIN_REQUIRED_ERROR,
} from "../../../../shared/scheduledTaskMessages";
import { mapScheduledTaskRemovalErrorMessage } from "./scheduledTaskRemovalErrors";

const messages = { adminRequiredMessage: "admin", stillRegisteredMessage: "still registered" };

describe("mapScheduledTaskRemovalErrorMessage", () => {
  it("maps administrator errors, also inside a wrapped message", () => {
    expect(
      mapScheduledTaskRemovalErrorMessage(`Error invoking remote method: Error: ${SCHEDULED_TASK_UNREGISTER_ADMIN_REQUIRED_ERROR}`, messages),
    ).toBe("admin");
  });

  it("maps still-registered errors", () => {
    expect(mapScheduledTaskRemovalErrorMessage(SCHEDULED_TASK_STILL_REGISTERED_ERROR, messages)).toBe(
      "still registered",
    );
  });

  it("keeps other errors", () => {
    expect(mapScheduledTaskRemovalErrorMessage("Could not read Windows Task Scheduler. x", messages)).toBe(
      "Could not read Windows Task Scheduler. x",
    );
  });
});
