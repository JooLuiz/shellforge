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
 * Role: Decides whether a file or folder path is a Windows path or a WSL path, and converts
 * between the forms. Only on Windows: "\\wsl.localhost\Ubuntu\home\x" is always a WSL path. When the
 * step opts in to WSL ("wsl": true or a "wslDistro"), "/home/x" is a WSL path too and "/mnt/c/x" is
 * the Windows path "C:\x"; otherwise "/x" keeps its Windows meaning (the current drive's root).
 * On other platforms every path stays as it is.
 * Not in this file: Running anything inside WSL (wslRunner.js).
 * Key dependencies: Node.js path module. Pure functions, no I/O.
 * See also: ui/src/renderer/tabs/custom-actions/utils/wslPathRules.ts (same rules for the editor)
 */

const path = require("node:path");

// "\\wsl.localhost\Ubuntu\rest" and "\\wsl$\Ubuntu\rest" ("/" or "\").
const WSL_UNC_PATH = /^[\\/]{2}(wsl\.localhost|wsl\$)[\\/]+([^\\/]+)(?:[\\/]+(.*))?$/i;
// One leading "/" (not "//", which is a UNC path).
const POSIX_ABSOLUTE_PATH = /^\/(?![\\/])/;
// Windows drives are mounted as /mnt/<lowercase letter> by default.
const MNT_DRIVE_PATH = /^\/mnt\/([a-z])(?:\/(.*))?$/;
const DISTRO_NAME = /^[A-Za-z0-9._-]+$/;

let platformOverride = null;

function currentPlatform() {
  return platformOverride ?? process.platform;
}

/** Tests only: pretend to run on `platform` (e.g. "win32"); null restores the real one. */
function setWslPlatformForTests(platform) {
  platformOverride = platform;
}

function isTemplateText(value) {
  return typeof value === "string" && value.includes("{{");
}

/** "/a/b/../c/" -> "/a/c"; backslashes count as separators. */
function normalizePosixPath(rawPath) {
  const normalized = path.posix.normalize(`/${rawPath.replace(/\\/g, "/")}`.replace(/^\/+/, "/"));
  return normalized.length > 1 ? normalized.replace(/\/+$/, "") : normalized;
}

/** "C:\rest" for "/mnt/c/rest", or null. */
function toWindowsDrivePath(posixPath) {
  const match = MNT_DRIVE_PATH.exec(posixPath);
  if (!match) {
    return null;
  }
  return `${match[1].toUpperCase()}:\\${(match[2] ?? "").replace(/\//g, "\\")}`;
}

function hasText(value) {
  return value !== undefined && value !== null && value !== "";
}

/** True when the step opts in to WSL for "/..." paths: "wsl": true or a "wslDistro". */
function stepUsesWsl(step) {
  return step?.wsl === true || hasText(step?.wslDistro);
}

/**
 * Classifies a path without checking the distro option:
 * { kind: "native", path } or { kind: "wsl", path, distro, style, uncHost }.
 * `path` is absolute (native: path.resolve; WSL: normalized POSIX path). `useWsl` (the step opted
 * in) makes "/..." a WSL path; UNC WSL paths are WSL either way.
 */
function classifyPath(rawPath, platform = currentPlatform(), { useWsl = false } = {}) {
  if (platform !== "win32") {
    return { kind: "native", path: path.resolve(rawPath) };
  }

  const uncMatch = WSL_UNC_PATH.exec(rawPath);
  if (uncMatch) {
    return {
      kind: "wsl",
      path: normalizePosixPath(uncMatch[3] ?? ""),
      distro: uncMatch[2],
      style: "unc",
      uncHost: uncMatch[1],
    };
  }

  if (useWsl && POSIX_ABSOLUTE_PATH.test(rawPath)) {
    const posixPath = normalizePosixPath(rawPath);
    const drivePath = toWindowsDrivePath(posixPath);
    if (drivePath) {
      return { kind: "native", path: path.resolve(drivePath), fromMnt: true };
    }
    return { kind: "wsl", path: posixPath, distro: null, style: "posix", uncHost: null };
  }

  return { kind: "native", path: path.resolve(rawPath) };
}

/** True when `rawPath` (template-free text) is handled inside WSL on this platform. */
function isWslPath(rawPath, platform = currentPlatform(), options = {}) {
  return typeof rawPath === "string" && classifyPath(rawPath, platform, options).kind === "wsl";
}

/** Returns why `value` can't be a WSL distro name, or null (unset and templates are fine). */
function findWslDistroIssue(value) {
  if (value === undefined || value === "" || isTemplateText(value)) {
    return null;
  }
  if (typeof value !== "string" || !DISTRO_NAME.test(value)) {
    return '"wslDistro" must be a WSL distro name (letters, digits, ".", "_" or "-"), e.g. "Ubuntu"';
  }
  return null;
}

/** Why the "wsl" / "wslDistro" options are wrong on their own, or null. */
function findWslOptionIssue(wsl, wslDistro) {
  if (wsl !== undefined && typeof wsl !== "boolean") {
    return '"wsl" must be true or false';
  }
  if (wsl === false && hasText(wslDistro)) {
    return '"wslDistro" can\'t be used with "wsl": false';
  }
  return findWslDistroIssue(wslDistro);
}

/**
 * Resolves a path for a file step. Returns { target } or { issue } (a config mistake).
 * `wsl: true` or a `wslDistro` opts in: "/..." paths then run inside WSL and a Windows path is a
 * mistake. `wslDistro` picks the distro and must match the one a "\\wsl.localhost\<distro>\..."
 * path names. On non-Windows both options are ignored.
 */
function resolveFileTarget(rawPath, { wsl, wslDistro, platform = currentPlatform() } = {}) {
  const useWsl = stepUsesWsl({ wsl, wslDistro });
  const target = classifyPath(rawPath, platform, { useWsl });

  if (platform !== "win32") {
    return { target };
  }

  const optionIssue = findWslOptionIssue(wsl, wslDistro);
  if (optionIssue || !useWsl) {
    return optionIssue ? { issue: optionIssue } : { target };
  }

  // "/mnt/c/x" was translated to "C:\x" and is handled on Windows.
  if (target.fromMnt) {
    return { target };
  }

  const optionName = hasText(wslDistro) ? "wslDistro" : "wsl";
  if (target.kind !== "wsl") {
    return { issue: `"${optionName}" only applies to WSL paths (e.g. /home/...), not "${rawPath}"` };
  }

  if (!hasText(wslDistro)) {
    return { target };
  }

  if (target.distro !== null && target.distro.toLowerCase() !== wslDistro.toLowerCase()) {
    return { issue: `"wslDistro" "${wslDistro}" doesn't match the distro in "${rawPath}"` };
  }

  return { target: { ...target, distro: target.distro ?? wslDistro } };
}

/** `posixPath` (inside the target's distro) written in the same form the user wrote the target. */
function formatWslPath(target, posixPath) {
  if (target.style !== "unc") {
    return posixPath;
  }
  return `\\\\${target.uncHost}\\${target.distro}${posixPath.replace(/\//g, "\\")}`;
}

/** The path to show in logs and store in context. */
function displayPath(target) {
  return target.kind === "wsl" ? formatWslPath(target, target.path) : target.path;
}

/** A short label for "where" a target lives, used to reject copies between places. */
function describeLocation(target) {
  if (target.kind !== "wsl") {
    return "Windows";
  }
  return target.distro ? `WSL (${target.distro})` : "WSL (default distro)";
}

module.exports = {
  classifyPath,
  stepUsesWsl,
  findWslOptionIssue,
  isWslPath,
  resolveFileTarget,
  findWslDistroIssue,
  formatWslPath,
  displayPath,
  describeLocation,
  normalizePosixPath,
  toWindowsDrivePath,
  setWslPlatformForTests,
};
