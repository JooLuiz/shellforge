/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as
 * published by the Free Software Foundation, either version 3 of the
 * License, or (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 */

"use strict";

/**
 * Role: Guards deletePath against targets that are never a sensible thing to delete: drive and
 * share roots, the home folder and every folder above it, and the main Windows system folders.
 * Folders inside them (e.g. C:\Windows\Temp\x, a cache under the home folder) are allowed.
 * Paths are compared both as written and in their real form (fs.realpathSync.native), so a short
 * name (C:\PROGRA~1) or a junction in a parent folder can't reach a protected folder. Admin shares
 * and device paths (\\host\C$\Windows, \\?\UNC\host\C$\..., \\?\C:\...) also count as their drive form.
 * Not in this file: Deleting (handlers/deletePathHandler.js) and load-time validation (pathStepValidators.js).
 * Key dependencies: Node.js fs, os and path modules.
 * See also: action-runner/handlers/deletePathHandler.js, ui/src/main/services/protectedPathsService.ts
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const SYSTEM_FOLDER_ENV_NAMES = ["SystemRoot", "ProgramFiles", "ProgramFiles(x86)", "ProgramData"];
const WINDOWS_DRIVE_PATH = /^[A-Za-z]:[\\/]/;
const WINDOWS_UNC_PATH = /^[\\/]{2}[^\\/]+[\\/]+[^\\/]+/;
// "\\host\C$\rest" and "\\?\UNC\host\C$\rest": an admin share is a whole drive, on any host.
const ADMIN_SHARE_PATH = /^[\\/]{2}(?:[?.][\\/]UNC[\\/]+)?[^\\/]+[\\/]+([A-Za-z])\$(?:[\\/]+(.*))?$/i;
// "\\?\C:\rest" and "\\.\C:\rest": device paths that name a drive directly.
const DEVICE_DRIVE_PATH = /^[\\/]{2}[?.][\\/]+([A-Za-z]):(?:[\\/]+(.*))?$/;
// "\\?\UNC\host\share\rest" and "\\.\UNC\host\share\rest": device paths that name a share.
const DEVICE_UNC_PATH = /^[\\/]{2}[?.][\\/]UNC[\\/]+([^\\/]+)[\\/]+([^\\/]+)(.*)$/i;
const REAL_FILE_SYSTEM = { lstatSync: fs.lstatSync, realpathSync: fs.realpathSync.native };

/**
 * True for a path that names one place on its own: on Windows "C:\..." or "\\server\share\...".
 * "\tmp" is not: Windows puts it on the current drive.
 */
function isFullyQualifiedPath(rawPath, platform = process.platform) {
  if (typeof rawPath !== "string") {
    return false;
  }
  if (platform === "win32") {
    return WINDOWS_DRIVE_PATH.test(rawPath) || WINDOWS_UNC_PATH.test(rawPath);
  }
  return path.isAbsolute(rawPath);
}

function tryRealpath(targetPath, fileSystem) {
  try {
    return fileSystem.realpathSync(targetPath);
  } catch {
    return null;
  }
}

/**
 * The real location deletePath would act on. A link is only unlinked, so the folder holding it
 * counts, not what it points to. A missing path keeps its name under its parent's real folder.
 */
function canonicalTarget(resolvedPath, fileSystem) {
  let resolveParentOnly;
  try {
    resolveParentOnly = fileSystem.lstatSync(resolvedPath).isSymbolicLink();
  } catch {
    resolveParentOnly = true;
  }

  if (!resolveParentOnly) {
    return tryRealpath(resolvedPath, fileSystem) ?? resolvedPath;
  }

  const parent = path.dirname(resolvedPath);
  const realParent = parent === resolvedPath ? null : tryRealpath(parent, fileSystem);
  return realParent ? path.join(realParent, path.basename(resolvedPath)) : resolvedPath;
}

function toComparable(absolutePath, platform) {
  const resolved = path.resolve(absolutePath);
  return platform === "win32" ? resolved.toLowerCase() : resolved;
}

/**
 * The drive form of an admin share or device path ("\\host\C$\Users\me" -> "C:\Users\me"), or
 * null. Any host counts: a remote machine's C$ is still a whole system drive.
 */
function toDriveForm(absolutePath) {
  const match = ADMIN_SHARE_PATH.exec(absolutePath) ?? DEVICE_DRIVE_PATH.exec(absolutePath);
  return match ? `${match[1].toUpperCase()}:\\${match[2] ?? ""}` : null;
}

/**
 * Other names Windows gives the same place: the plain share form of a "\\?\UNC\" or "\\.\UNC\"
 * path ("\\?\UNC\host\share\x" -> "\\host\share\x") and the drive form of an admin share or
 * device path. Pure string mapping, no file system access.
 */
function toAlternateForms(absolutePath) {
  const uncMatch = DEVICE_UNC_PATH.exec(absolutePath);
  const plainUnc = uncMatch ? `\\\\${uncMatch[1]}\\${uncMatch[2]}${uncMatch[3]}` : null;
  const driveForm = toDriveForm(absolutePath);
  return [plainUnc, driveForm].filter(Boolean);
}

/** The path itself plus, on Windows, its other forms (see toAlternateForms). */
function withDriveForms(absolutePaths, platform) {
  if (platform !== "win32") {
    return absolutePaths;
  }
  return absolutePaths.flatMap((absolutePath) => [absolutePath, ...toAlternateForms(absolutePath)]);
}

function isFilesystemRoot(absolutePath) {
  const resolved = path.resolve(absolutePath);
  return path.parse(resolved).root === resolved;
}

/** The folder itself plus every folder above it, up to and including its root. */
function listSelfAndAncestors(folderPath) {
  const folders = [];
  let current = path.resolve(folderPath);

  for (;;) {
    folders.push(current);
    const parent = path.dirname(current);
    if (parent === current) {
      return folders;
    }
    current = parent;
  }
}

function readEnvValue(env, name) {
  // Windows env names are case-insensitive, but a plain object (tests, a copied env) is not.
  const matchingKey = Object.keys(env).find((key) => key.toLowerCase() === name.toLowerCase());
  const value = matchingKey === undefined ? undefined : env[matchingKey];
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Comparable forms of each folder: as written and its real path (when it exists). */
function toComparableForms(folders, platform, fileSystem) {
  const forms = folders.flatMap((folder) => [folder, tryRealpath(folder, fileSystem)].filter(Boolean));
  return new Set(forms.map((folder) => toComparable(folder, platform)));
}

/** The home folder (as written and real) and every folder above each. */
function listHomeFolders(homeDir, fileSystem) {
  if (!homeDir) {
    return [];
  }
  const realHome = tryRealpath(homeDir, fileSystem);
  return [homeDir, realHome].filter(Boolean).flatMap(listSelfAndAncestors);
}

/**
 * Returns why `absolutePath` must not be deleted, or null when it is allowed.
 * `options` (homeDir, env, platform, fileSystem: { lstatSync, realpathSync }) exist for tests;
 * they default to the current process and the real file system.
 */
function findProtectedPathIssue(absolutePath, options = {}) {
  const {
    homeDir = os.homedir(),
    env = process.env,
    platform = process.platform,
    fileSystem = REAL_FILE_SYSTEM,
  } = options;
  const resolved = path.resolve(absolutePath);
  const targetPaths = withDriveForms([resolved, canonicalTarget(resolved, fileSystem)], platform);
  const targetForms = targetPaths.map((form) => toComparable(form, platform));

  if (targetPaths.some(isFilesystemRoot)) {
    return "refusing to delete a drive or share root";
  }

  const homeForms = toComparableForms(listHomeFolders(homeDir, fileSystem), platform, fileSystem);
  if (targetForms.some((form) => homeForms.has(form))) {
    return "refusing to delete the home folder or a folder that contains it";
  }

  const systemFolders = SYSTEM_FOLDER_ENV_NAMES.map((name) => readEnvValue(env, name)).filter(Boolean);
  const systemForms = toComparableForms(systemFolders, platform, fileSystem);
  return targetForms.some((form) => systemForms.has(form)) ? "refusing to delete a system folder" : null;
}

module.exports = {
  findProtectedPathIssue,
  isFullyQualifiedPath,
  toAlternateForms,
};
