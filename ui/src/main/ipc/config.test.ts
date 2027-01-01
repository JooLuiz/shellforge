import { beforeEach, describe, expect, it, vi } from "vitest";
import { IPC_CHANNELS } from "./channels";

type Handler = (event: unknown, ...args: unknown[]) => unknown;

const handlers = new Map<string, Handler>();
const readConfigMock = vi.fn();
const writeConfigMock = vi.fn();
const scheduleMock = vi.fn();

vi.mock("electron", () => ({
  ipcMain: {
    handle: (channel: string, handler: Handler) => handlers.set(channel, handler),
  },
}));

vi.mock("../services/configService", () => ({
  readConfig: (...args: unknown[]) => readConfigMock(...args),
  writeConfig: (...args: unknown[]) => writeConfigMock(...args),
}));

vi.mock("../services/profileSyncService", () => ({
  getProfileSyncService: () => ({ schedule: scheduleMock }),
}));

describe("config IPC", () => {
  beforeEach(async () => {
    handlers.clear();
    vi.clearAllMocks();
    const { registerConfigIpcHandlers } = await import("./config");
    registerConfigIpcHandlers("win32");
  });

  it("reads config", () => {
    readConfigMock.mockReturnValue({ ui: {} });
    expect(handlers.get(IPC_CHANNELS.configRead)?.({})).toEqual({ ui: {} });
  });

  it("queues a background profile sync after a successful write", () => {
    const config = { ui: {} };
    handlers.get(IPC_CHANNELS.configWrite)?.({}, config);

    expect(writeConfigMock).toHaveBeenCalledWith(config);
    expect(scheduleMock).toHaveBeenCalledTimes(1);
    expect(writeConfigMock.mock.invocationCallOrder[0]).toBeLessThan(
      scheduleMock.mock.invocationCallOrder[0],
    );
  });

  it("does not queue a sync when the write fails", () => {
    writeConfigMock.mockImplementation(() => {
      throw new Error("invalid action");
    });

    expect(() => handlers.get(IPC_CHANNELS.configWrite)?.({}, {})).toThrow("invalid action");
    expect(scheduleMock).not.toHaveBeenCalled();
  });

  it("writes without a profile sync on Linux", async () => {
    writeConfigMock.mockReset();
    handlers.clear();
    const { registerConfigIpcHandlers } = await import("./config");
    registerConfigIpcHandlers("linux");
    const config = { ui: {} };

    handlers.get(IPC_CHANNELS.configWrite)?.({}, config);

    expect(writeConfigMock).toHaveBeenCalledWith(config);
    expect(scheduleMock).not.toHaveBeenCalled();
  });
});
