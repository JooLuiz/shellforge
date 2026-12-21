/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ScheduledTasksOverview } from "../../shared/types";
import { useScheduledTasksOverview } from "./useScheduledTasksOverview";

const OVERVIEW: ScheduledTasksOverview = {
  tasks: [],
  leftoverTasks: [{ taskName: "Old", state: "Ready", command: "restart" }],
  registryError: undefined,
};

describe("useScheduledTasksOverview", () => {
  const list = vi.fn(async () => OVERVIEW);

  beforeEach(() => {
    vi.clearAllMocks();
    window.api = { scheduledTasks: { list } } as unknown as typeof window.api;
  });

  it("waits until active, then loads once", async () => {
    const { result, rerender } = renderHook(
      ({ isActive }) => useScheduledTasksOverview({ isActive, unknownLoadErrorMessage: "unknown" }),
      { initialProps: { isActive: false } },
    );

    expect(list).not.toHaveBeenCalled();
    expect(result.current.overview).toEqual({ tasks: [], leftoverTasks: [] });

    rerender({ isActive: true });
    await waitFor(() => expect(result.current.overview).toBe(OVERVIEW));
    expect(result.current.isLoading).toBe(false);

    rerender({ isActive: true });
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("reloads on refresh", async () => {
    const { result } = renderHook(() =>
      useScheduledTasksOverview({ isActive: true, unknownLoadErrorMessage: "unknown" }),
    );
    await waitFor(() => expect(result.current.overview).toBe(OVERVIEW));

    await act(async () => {
      await result.current.refresh();
    });

    expect(list).toHaveBeenCalledTimes(2);
  });

  it.each([
    [new Error("bridge failed"), "bridge failed"],
    ["not an error", "unknown"],
  ])("reports load failures (%#)", async (error, message) => {
    list.mockRejectedValueOnce(error);
    const { result } = renderHook(() =>
      useScheduledTasksOverview({ isActive: true, unknownLoadErrorMessage: "unknown" }),
    );

    await waitFor(() => expect(result.current.loadError).toBe(message));
    expect(result.current.isLoading).toBe(false);
  });

  it("fails clearly without the desktop bridge", async () => {
    window.api = undefined as unknown as typeof window.api;
    const { result } = renderHook(() =>
      useScheduledTasksOverview({ isActive: true, unknownLoadErrorMessage: "unknown" }),
    );

    await waitFor(() => expect(result.current.loadError).toBe("Desktop bridge unavailable"));
  });
});
