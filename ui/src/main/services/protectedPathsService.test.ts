import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { listProtectedDeletePaths } from "./protectedPathsService";

describe("listProtectedDeletePaths", () => {
  it("lists the home folder and the folders above it, without the root", () => {
    const homeDir = path.resolve("/protected-test/Users/alice");
    const { homeFolders } = listProtectedDeletePaths({ homeDir, env: {} });

    expect(homeFolders).toContain(homeDir);
    expect(homeFolders).toContain(path.dirname(homeDir));
    expect(homeFolders).not.toContain(path.parse(homeDir).root);
  });

  it("reads system folders from env names case-insensitively", () => {
    const windowsDir = path.resolve("/protected-test/Windows");
    const { systemFolders } = listProtectedDeletePaths({
      homeDir: "",
      env: { SYSTEMROOT: windowsDir, ProgramData: "" },
    });

    expect(systemFolders).toEqual([windowsDir]);
  });

  it.runIf(process.platform === "win32")("adds the real path of a folder reached through a junction", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "shellforge-protected-"));
    try {
      const realHome = path.join(root, "real", "home");
      fs.mkdirSync(realHome, { recursive: true });
      fs.symlinkSync(path.join(root, "real"), path.join(root, "alias"), "junction");

      const { homeFolders } = listProtectedDeletePaths({ homeDir: path.join(root, "alias", "home"), env: {} });

      expect(homeFolders).toContain(path.join(root, "alias", "home"));
      expect(homeFolders).toContain(fs.realpathSync.native(realHome));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
