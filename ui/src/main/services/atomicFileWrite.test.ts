import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeFileAtomically } from "./atomicFileWrite";

describe("writeFileAtomically", () => {
  let tempRoot = "";

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "shellforge-atomic-write-"));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it("creates a missing file", async () => {
    const targetPath = path.join(tempRoot, "profile.ps1");
    await writeFileAtomically(targetPath, "hello");

    expect(fs.readFileSync(targetPath, "utf8")).toBe("hello");
    expect(fs.readdirSync(tempRoot)).toEqual(["profile.ps1"]);
  });

  it("replaces an existing file and leaves no temp file", async () => {
    const targetPath = path.join(tempRoot, "profile.ps1");
    fs.writeFileSync(targetPath, "old content", "utf8");
    fs.writeFileSync(`${targetPath}.shellforge-tmp`, "leftover", "utf8");

    await writeFileAtomically(targetPath, "new");

    expect(fs.readFileSync(targetPath, "utf8")).toBe("new");
    expect(fs.readdirSync(tempRoot)).toEqual(["profile.ps1"]);
  });

  it("removes the temp file and rethrows when the rename fails", async () => {
    const targetPath = path.join(tempRoot, "profile.ps1");
    fs.mkdirSync(targetPath);
    fs.writeFileSync(path.join(targetPath, "inside.txt"), "x", "utf8");

    await expect(writeFileAtomically(targetPath, "new")).rejects.toThrow();
    expect(fs.existsSync(`${targetPath}.shellforge-tmp`)).toBe(false);
    expect(fs.statSync(targetPath).isDirectory()).toBe(true);
  });

  it("rethrows unexpected realpath errors without writing", async () => {
    const error = Object.assign(new Error("denied"), { code: "EACCES" });
    vi.spyOn(fs.promises, "realpath").mockRejectedValueOnce(error);
    const targetPath = path.join(tempRoot, "profile.ps1");

    await expect(writeFileAtomically(targetPath, "new")).rejects.toThrow("denied");
    expect(fs.readdirSync(tempRoot)).toEqual([]);
  });

  it("writes through a symlink and keeps the link", async (context) => {
    const realDirectory = path.join(tempRoot, "dotfiles");
    fs.mkdirSync(realDirectory);
    const realPath = path.join(realDirectory, "profile.ps1");
    fs.writeFileSync(realPath, "old", "utf8");
    const linkPath = path.join(tempRoot, "profile-link.ps1");
    try {
      fs.symlinkSync(realPath, linkPath, "file");
    } catch {
      // Creating symlinks on Windows needs Developer Mode or admin rights.
      context.skip();
      return;
    }

    await writeFileAtomically(linkPath, "new");

    expect(fs.lstatSync(linkPath).isSymbolicLink()).toBe(true);
    expect(fs.readFileSync(realPath, "utf8")).toBe("new");
  });
});
