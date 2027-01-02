import { beforeEach, describe, expect, it, vi } from "vitest";
import { registerAppIpcHandlers } from "./registerAppIpcHandlers";
import { registerBrowserProfilesIpcHandlers } from "./browserProfiles";
import { registerConfigIpcHandlers } from "./config";
import { registerCustomActionsIpcHandlers } from "./customActions";
import { registerLocaleIpcHandlers } from "./locale";
import { registerPathsIpcHandlers } from "./paths";
import { registerProfileIpcHandlers } from "./profile";
import { registerScheduledTasksIpcHandlers } from "./scheduledTasks";
import { registerThemeIpcHandlers } from "./theme";

vi.mock("./browserProfiles", () => ({ registerBrowserProfilesIpcHandlers: vi.fn() }));
vi.mock("./config", () => ({ registerConfigIpcHandlers: vi.fn() }));
vi.mock("./customActions", () => ({ registerCustomActionsIpcHandlers: vi.fn() }));
vi.mock("./locale", () => ({ registerLocaleIpcHandlers: vi.fn() }));
vi.mock("./paths", () => ({ registerPathsIpcHandlers: vi.fn() }));
vi.mock("./profile", () => ({ registerProfileIpcHandlers: vi.fn() }));
vi.mock("./scheduledTasks", () => ({ registerScheduledTasksIpcHandlers: vi.fn() }));
vi.mock("./theme", () => ({ registerThemeIpcHandlers: vi.fn() }));

const SHARED_REGISTERS = [
  registerBrowserProfilesIpcHandlers,
  registerPathsIpcHandlers,
  registerCustomActionsIpcHandlers,
];

describe("registerAppIpcHandlers", () => {
  const getMainWindow = (): null => null;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("registers every handler on Windows", () => {
    registerAppIpcHandlers(getMainWindow, "win32");

    expect(registerConfigIpcHandlers).toHaveBeenCalledWith("win32");
    expect(registerProfileIpcHandlers).toHaveBeenCalledTimes(1);
    expect(registerScheduledTasksIpcHandlers).toHaveBeenCalledTimes(1);
    SHARED_REGISTERS.forEach((register) => expect(register).toHaveBeenCalledTimes(1));
    expect(registerThemeIpcHandlers).toHaveBeenCalledWith(getMainWindow);
    expect(registerLocaleIpcHandlers).toHaveBeenCalledWith(getMainWindow);
  });

  it("leaves out the profile and scheduled task handlers on Linux", () => {
    registerAppIpcHandlers(getMainWindow, "linux");

    expect(registerConfigIpcHandlers).toHaveBeenCalledWith("linux");
    expect(registerProfileIpcHandlers).not.toHaveBeenCalled();
    expect(registerScheduledTasksIpcHandlers).not.toHaveBeenCalled();
    SHARED_REGISTERS.forEach((register) => expect(register).toHaveBeenCalledTimes(1));
    expect(registerThemeIpcHandlers).toHaveBeenCalledWith(getMainWindow);
    expect(registerLocaleIpcHandlers).toHaveBeenCalledWith(getMainWindow);
  });
});
