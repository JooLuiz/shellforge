import type { ProtectedDeletePaths } from "../../../../shared/types";

// The folder list comes from the main process (protectedPathsService.ts). The runner makes the
// final check and also resolves short names and junctions in the typed path.

function toComparable(folderPath: string): string {
  return folderPath.trim().replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase();
}

function includesFolder(folders: string[], comparablePath: string): boolean {
  return folders.some((folder) => toComparable(folder) === comparablePath);
}

/** Why deletePath must not target `targetPath`, or null (also while the list is not loaded yet). */
export function findProtectedDeletePathIssue(
  targetPath: string,
  protectedPaths: ProtectedDeletePaths | null | undefined,
): string | null {
  if (!protectedPaths) {
    return null;
  }

  const comparablePath = toComparable(targetPath);
  if (includesFolder(protectedPaths.homeFolders, comparablePath)) {
    return "Deleting your home folder or a folder that contains it is not allowed.";
  }
  if (includesFolder(protectedPaths.systemFolders, comparablePath)) {
    return "Deleting a system folder (Windows, Program Files, ProgramData) is not allowed.";
  }
  return null;
}
