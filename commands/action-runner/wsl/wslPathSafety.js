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
 * Role: Guards deletePath on WSL paths, like pathSafety.js does for Windows paths. Refused: "/",
 * every top-level folder ("/home", "/usr", ...), "/home/<name>", "/mnt/<name>", the WSL home folder
 * and every folder above it, and anything that really lives on a Windows drive ("/mnt/c/...":
 * use the Windows path, which gets the Windows checks). Folders inside the others are allowed.
 * Two layers: findWslDeletePathIssue checks the path as written (load time and before running);
 * DELETE_GUARD_SCRIPT checks its real location inside WSL (links resolved, $HOME known).
 * Not in this file: Deleting (wslPathOps.js) and Windows paths (pathSafety.js).
 * Key dependencies: wslExitCodes, wslPaths.
 * See also: ui/src/renderer/tabs/custom-actions/utils/wslPathRules.ts (same static rules)
 */

const { WSL_EXIT_CODES } = require("./wslExitCodes");
const { normalizePosixPath } = require("./wslPaths");

const MESSAGES = Object.freeze({
  root: "refusing to delete the WSL root folder",
  topLevel: "refusing to delete a top-level WSL folder",
  home: "refusing to delete a home folder",
  mount: "refusing to delete a /mnt mount folder",
  windowsDrive: "refusing to delete a Windows drive path through WSL; use the Windows path (e.g. C:\\...)",
  homeAncestor: "refusing to delete the home folder or a folder that contains it",
});

/** Returns why the WSL path `posixPath` (as written) must not be deleted, or null. */
function findWslDeletePathIssue(posixPath) {
  const normalized = normalizePosixPath(posixPath);
  const parts = normalized.split("/").filter(Boolean);

  if (parts.length === 0) {
    return MESSAGES.root;
  }
  if (parts.length === 1) {
    return MESSAGES.topLevel;
  }
  if (parts.length === 2 && parts[0] === "home") {
    return MESSAGES.home;
  }
  if (parts.length === 2 && parts[0] === "mnt") {
    return MESSAGES.mount;
  }
  if (parts[0] === "mnt" && /^[a-z]$/.test(parts[1])) {
    return MESSAGES.windowsDrive;
  }
  return null;
}

// Defines guard_delete_target "<real path>": the same rules on the real path, plus $HOME.
// In "case" patterns "*" also matches "/".
const DELETE_GUARD_SCRIPT = `guard_delete_target() {
  guard_target="$1"
  refused=${WSL_EXIT_CODES.REFUSED}
  [ "$guard_target" = "/" ] && fail "$refused" "${MESSAGES.root}"
  case "\${guard_target#/}" in
    */*) ;;
    *) fail "$refused" "${MESSAGES.topLevel}" ;;
  esac
  case "$guard_target" in
    /home/*/*) ;;
    /home/*) fail "$refused" "${MESSAGES.home}" ;;
  esac
  case "$guard_target" in
    /mnt/[a-z]/*) fail "$refused" "${MESSAGES.windowsDrive.replace(/\\/g, "\\\\")}" ;;
    /mnt/*/*) ;;
    /mnt/*) fail "$refused" "${MESSAGES.mount}" ;;
  esac
  guard_home="$(realpath -m -- "\${HOME:-/}")"
  case "$guard_home/" in
    "$guard_target"/*) fail "$refused" "${MESSAGES.homeAncestor}" ;;
  esac
  return 0
}
`;

module.exports = {
  findWslDeletePathIssue,
  DELETE_GUARD_SCRIPT,
  WSL_DELETE_MESSAGES: MESSAGES,
};
