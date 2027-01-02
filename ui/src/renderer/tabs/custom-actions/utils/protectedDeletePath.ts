import type { ProtectedDeletePaths } from "../../../../shared/types";

// The folder list comes from the main process (protectedPathsService.ts). The runner makes the
// final check and also resolves short names and junctions in the typed path.

// Same as commands/action-runner/pathSafety.js: "\\?\UNC\host\share\rest" and "\\.\UNC\host\share\rest"
// reach the same place as "\\host\share\rest"; "\\host\C$\rest" (any host, "/" or "\") reaches the
// same place as "C:\rest", and so do "\\?\C:\rest" and "\\.\C:\rest".
const DEVICE_UNC_PATH = /^[\\/]{2}[?.][\\/]UNC[\\/]+([^\\/]+)[\\/]+([^\\/]+)(.*)$/i;
const ADMIN_SHARE_PATH = /^[\\/]{2}[^\\/]+[\\/]+([A-Za-z])\$(?:[\\/]+(.*))?$/i;
const DEVICE_DRIVE_PATH = /^[\\/]{2}[?.][\\/]+([A-Za-z]):(?:[\\/]+(.*))?$/;

/** A device UNC path in its plain form ("\\?\UNC\host\share\x" -> "\\host\share\x"); other paths unchanged. */
function toPlainUncForm(targetPath: string): string {
  const match = DEVICE_UNC_PATH.exec(targetPath);
  return match ? `\\\\${match[1]}\\${match[2]}${match[3]}` : targetPath;
}

/**
 * A device UNC, admin-share or device drive path in its plain form ("\\?\UNC\host\share" -> "\\host\share",
 * "\\localhost\C$\Users" -> "C:\Users"); other paths unchanged.
 */
export function toAdminShareDriveForm(targetPath: string): string {
  const plainPath = toPlainUncForm(targetPath);
  const match = ADMIN_SHARE_PATH.exec(plainPath) ?? DEVICE_DRIVE_PATH.exec(plainPath);
  if (!match) {
    return plainPath;
  }
  return `${match[1].toUpperCase()}:\\${match[2] ?? ""}`;
}

export interface ProtectedDeletePathOptions {
  /** POSIX paths are case-sensitive; Windows paths (the default) are not. */
  caseSensitive?: boolean;
}

function toComparable(folderPath: string, caseSensitive: boolean): string {
  const comparable = folderPath.trim().replace(/\//g, "\\").replace(/\\+$/, "");
  return caseSensitive ? comparable : comparable.toLowerCase();
}

function includesFolder(folders: string[], comparablePath: string, caseSensitive: boolean): boolean {
  return folders.some((folder) => toComparable(folder, caseSensitive) === comparablePath);
}

/** Why deletePath must not target `targetPath`, or null (also while the list is not loaded yet). */
export function findProtectedDeletePathIssue(
  targetPath: string,
  protectedPaths: ProtectedDeletePaths | null | undefined,
  { caseSensitive = false }: ProtectedDeletePathOptions = {},
): string | null {
  if (!protectedPaths) {
    return null;
  }

  const comparablePath = toComparable(toAdminShareDriveForm(targetPath), caseSensitive);
  if (includesFolder(protectedPaths.homeFolders, comparablePath, caseSensitive)) {
    return "Deleting your home folder or a folder that contains it is not allowed.";
  }
  if (includesFolder(protectedPaths.systemFolders, comparablePath, caseSensitive)) {
    return "Deleting a system folder (Windows, Program Files, ProgramData) is not allowed.";
  }
  return null;
}
