import { isWindowsPlatform } from "../../../../shared/platform";
import type { ActionStep } from "../../../../shared/types";
import { getRendererPlatform } from "../../../hooks/appPlatform";

// Mirrors commands/action-runner/wsl/wslPaths.js and wsl/wslPathSafety.js (static rules only; the
// runner also checks the real location inside WSL). On Windows "\\wsl.localhost\..." paths are
// always WSL paths, "/..." paths only when the step opts in ("wsl": true or a "wslDistro").
// On Linux every path is native (kind "windows" then means "native") and WSL is never used.

const WSL_UNC_PATH = /^[\\/]{2}(wsl\.localhost|wsl\$)[\\/]+([^\\/]+)(?:[\\/]+(.*))?$/i;
const POSIX_ABSOLUTE_PATH = /^\/(?![\\/])/;
const MNT_DRIVE_PATH = /^\/mnt\/([a-z])(?:\/(.*))?$/;
const DISTRO_NAME = /^[A-Za-z0-9._-]+$/;

export type EditorPathKind =
  | { kind: "windows"; path: string }
  | { kind: "wsl"; posixPath: string; distro: string | null };

/** The steps (and their path fields) that accept WSL paths and "wslDistro". */
export const WSL_PATH_FIELDS: Readonly<Record<string, readonly string[]>> = {
  listPaths: ["path"],
  copyPath: ["from", "to"],
  deletePath: ["path"],
  createDir: ["path"],
  readFile: ["path"],
  writeFile: ["path"],
  apiRequest: ["saveTo", "saveToDir"],
};

function isTemplateText(value: unknown): boolean {
  return typeof value === "string" && value.includes("{{");
}

/** "/a/b/../c/" -> "/a/c"; backslashes count as separators. */
export function normalizePosixPath(rawPath: string): string {
  const parts: string[] = [];
  rawPath
    .replace(/\\/g, "/")
    .split("/")
    .forEach((part) => {
      if (part === "..") {
        parts.pop();
      } else if (part !== "" && part !== ".") {
        parts.push(part);
      }
    });
  return `/${parts.join("/")}`;
}

/** True when the step opts in to WSL for "/..." paths: "wsl": true or a "wslDistro". */
export function stepUsesWsl(step: ActionStep): boolean {
  return step.wsl === true || (step.wslDistro !== undefined && step.wslDistro !== null && step.wslDistro !== "");
}

/**
 * Windows path, or WSL path with the distro a "\\wsl.localhost\<distro>\..." path names.
 * `useWsl` (the step opted in) makes "/..." a WSL path and "/mnt/c/x" the Windows path "C:\x".
 */
export function classifyEditorPath(
  rawPath: string,
  useWsl = false,
  platform: string = getRendererPlatform(),
): EditorPathKind {
  if (!isWindowsPlatform(platform)) {
    return { kind: "windows", path: rawPath };
  }

  const uncMatch = WSL_UNC_PATH.exec(rawPath);
  if (uncMatch) {
    return { kind: "wsl", posixPath: normalizePosixPath(uncMatch[3] ?? ""), distro: uncMatch[2] };
  }

  if (useWsl && POSIX_ABSOLUTE_PATH.test(rawPath)) {
    const posixPath = normalizePosixPath(rawPath);
    const driveMatch = MNT_DRIVE_PATH.exec(posixPath);
    if (driveMatch) {
      return { kind: "windows", path: `${driveMatch[1].toUpperCase()}:\\${(driveMatch[2] ?? "").replace(/\//g, "\\")}` };
    }
    return { kind: "wsl", posixPath, distro: null };
  }

  return { kind: "windows", path: rawPath };
}

export function describeLocation(target: EditorPathKind): string {
  if (target.kind === "windows") {
    return "Windows";
  }
  return target.distro ? `WSL (${target.distro})` : "WSL (default distro)";
}

/** Returns why the WSL path (as written) can't be deleted, or null. */
export function findWslDeletePathIssue(posixPath: string): string | null {
  const parts = normalizePosixPath(posixPath).split("/").filter(Boolean);

  if (parts.length === 0) {
    return "Deleting the WSL root folder is not allowed.";
  }
  if (parts.length === 1) {
    return "Deleting a top-level WSL folder is not allowed.";
  }
  if (parts.length === 2 && parts[0] === "home") {
    return "Deleting a home folder is not allowed.";
  }
  if (parts.length === 2 && parts[0] === "mnt") {
    return "Deleting a /mnt mount folder is not allowed.";
  }
  if (parts[0] === "mnt" && /^[a-z]$/.test(parts[1])) {
    return "Deleting a Windows drive path through WSL is not allowed; use the Windows path (e.g. C:\\...).";
  }
  return null;
}

/** Returns why `value` can't be a WSL distro name, or null (unset and templates are fine). */
export function findWslDistroIssue(value: unknown): string | null {
  if (value === undefined || value === "" || isTemplateText(value)) {
    return null;
  }
  if (typeof value !== "string" || !DISTRO_NAME.test(value)) {
    return 'WSL distro must be a distro name (letters, digits, ".", "_" or "-"), e.g. "Ubuntu".';
  }
  return null;
}

/** True when the WSL distro and timeout fields are worth showing: the step opted in, or a path is a UNC WSL path. */
export function mayUseWslPath(step: ActionStep, platform: string = getRendererPlatform()): boolean {
  if (!isWindowsPlatform(platform)) {
    return false;
  }
  if (stepUsesWsl(step) || step.wslDistro !== undefined) {
    return true;
  }
  return (WSL_PATH_FIELDS[step.action] ?? []).some((fieldKey) => {
    const value = step[fieldKey];
    return typeof value === "string" && !isTemplateText(value) && classifyEditorPath(value).kind === "wsl";
  });
}

/** Returns why the "wsl" / "wslDistro" combination is wrong, or null. */
export function findWslOptionIssue(step: ActionStep): string | null {
  if (step.wsl !== undefined && typeof step.wsl !== "boolean") {
    return "Run in WSL must be on or off.";
  }
  if (step.wsl === false && step.wslDistro !== undefined && step.wslDistro !== "") {
    return 'WSL distro can\'t be used with Run in WSL turned off.';
  }
  return findWslDistroIssue(step.wslDistro);
}
