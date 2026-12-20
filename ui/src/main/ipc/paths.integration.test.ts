import { beforeEach, describe, expect, it, vi } from "vitest";
import { IPC_CHANNELS } from "./channels";

const ipcMainHandleMock = vi.fn();
const listProtectedDeletePathsMock = vi.fn();

vi.mock("electron", () => ({
  ipcMain: {
    handle: ipcMainHandleMock,
  },
}));

vi.mock("../services/protectedPathsService", () => ({
  listProtectedDeletePaths: listProtectedDeletePathsMock,
}));

describe("paths IPC registration", () => {
  beforeEach(() => {
    ipcMainHandleMock.mockReset();
    listProtectedDeletePathsMock.mockReset();
    vi.resetModules();
  });

  it("registers the protected delete targets handler", async () => {
    const { registerPathsIpcHandlers } = await import("./paths");

    registerPathsIpcHandlers();

    expect(ipcMainHandleMock).toHaveBeenCalledTimes(1);
    expect(ipcMainHandleMock).toHaveBeenCalledWith(
      IPC_CHANNELS.pathsProtectedDeleteTargets,
      expect.any(Function),
    );
  });

  it("returns the protected folders from the service", async () => {
    const protectedPaths = { homeFolders: ["C:/Users/me"], systemFolders: ["C:/Windows"] };
    listProtectedDeletePathsMock.mockReturnValue(protectedPaths);
    const { registerPathsIpcHandlers } = await import("./paths");

    registerPathsIpcHandlers();
    const handler = ipcMainHandleMock.mock.calls[0][1] as () => unknown;

    expect(handler()).toEqual(protectedPaths);
    expect(listProtectedDeletePathsMock).toHaveBeenCalledWith();
  });
});
