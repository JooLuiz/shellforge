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
 * Role: Copies one symlink or junction for copyPath as a link pointing to the same target, never
 * its contents. fs.cpSync doesn't do this reliably for Windows junctions, so copyPath hands links here.
 * Not in this file: Copying files and folders (handlers/copyPathHandler.js).
 * Key dependencies: Node.js fs and path modules, pathStepErrors.
 * See also: action-runner/handlers/copyPathHandler.js
 */

const fs = require("node:fs");
const path = require("node:path");
const { notRetryablePathError } = require("./pathStepErrors");

const ACTION = "copyPath";

function isFolder(targetPath) {
  try {
    return fs.statSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Link type to recreate: a folder target becomes a junction when the target is absolute (no admin
 * rights needed on Windows), otherwise a folder symlink; anything else a file symlink.
 */
function readLinkType(sourcePath, linkTarget) {
  if (!isFolder(sourcePath)) {
    return "file";
  }
  return path.isAbsolute(linkTarget) ? "junction" : "dir";
}

/** null when nothing is at destPath, otherwise whether it is a link. */
function readExistingIsLink(destPath) {
  try {
    return fs.lstatSync(destPath).isSymbolicLink();
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

/**
 * Recreates the link at sourcePath as destPath. Returns false when an existing link was kept
 * (overwrite false). A real file or folder at destPath is never replaced by a link.
 */
function copyLinkEntry(sourcePath, destPath, overwrite) {
  const existingIsLink = readExistingIsLink(destPath);

  if (existingIsLink === false) {
    throw notRetryablePathError(ACTION, `can't replace "${destPath}" with a link: it is a file or folder`);
  }

  if (existingIsLink === true) {
    if (!overwrite) {
      return false;
    }
    fs.rmSync(destPath, { force: true });
  }

  const linkTarget = fs.readlinkSync(sourcePath);
  createLink(linkTarget, destPath, readLinkType(sourcePath, linkTarget));
  return true;
}

/**
 * fs.symlinkSync, except EPERM on a file or folder symlink fails at once with a hint: retrying won't
 * grant the right. libuv maps both a missing symlink right (Developer Mode or admin rights on Windows)
 * and access denied to EPERM, so the hint names both. A junction never needs the right, so its EPERM
 * (e.g. access denied on the folder) is passed through and stays retryable.
 */
function createLink(linkTarget, destPath, linkType) {
  try {
    fs.symlinkSync(linkTarget, destPath, linkType);
  } catch (error) {
    if (error?.code !== "EPERM" || linkType === "junction") {
      throw error;
    }
    throw notRetryablePathError(
      ACTION,
      `can't create link "${destPath}": permission denied (symlinks need Developer Mode or admin rights on Windows, or the folder isn't writable; or add the link's name to "exclude")`
    );
  }
}

module.exports = {
  copyLinkEntry,
};
