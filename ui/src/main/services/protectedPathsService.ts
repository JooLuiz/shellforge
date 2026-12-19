import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ProtectedDeletePaths } from "../../shared/types";

// Mirrors commands/action-runner/pathSafety.js so the editor can warn before saving. The runner
// still makes the final check (it also resolves short names and junctions in the typed path).
const SYSTEM_FOLDER_ENV_NAMES = ["SystemRoot", "ProgramFiles", "ProgramFiles(x86)", "ProgramData"];

interface ProtectedPathsOptions {
  homeDir?: string;
  env?: NodeJS.ProcessEnv;
}

function tryRealpath(folderPath: string): string | null {
  try {
    return fs.realpathSync.native(folderPath);
  } catch {
    return null;
  }
}

/** Each folder as written plus its real path when that differs. */
function withRealPaths(folders: string[]): string[] {
  const forms = folders.flatMap((folder) => [path.resolve(folder), tryRealpath(folder)]);
  return [...new Set(forms.filter((form): form is string => form !== null))];
}

/** The folder and every folder above it, without the root (the editor refuses roots itself). */
function listSelfAndAncestors(folderPath: string): string[] {
  const folders: string[] = [];
  let current = path.resolve(folderPath);

  while (path.dirname(current) !== current) {
    folders.push(current);
    current = path.dirname(current);
  }
  return folders;
}

function readEnvValue(env: NodeJS.ProcessEnv, name: string): string | null {
  const matchingKey = Object.keys(env).find((key) => key.toLowerCase() === name.toLowerCase());
  const value = matchingKey === undefined ? undefined : env[matchingKey];
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function listProtectedDeletePaths(options: ProtectedPathsOptions = {}): ProtectedDeletePaths {
  const { homeDir = os.homedir(), env = process.env } = options;
  const homes = homeDir ? withRealPaths([homeDir]) : [];
  const systemFolders = SYSTEM_FOLDER_ENV_NAMES.map((name) => readEnvValue(env, name)).filter(
    (folder): folder is string => folder !== null,
  );

  return {
    homeFolders: withRealPaths(homes.flatMap(listSelfAndAncestors)),
    systemFolders: withRealPaths(systemFolders),
  };
}
