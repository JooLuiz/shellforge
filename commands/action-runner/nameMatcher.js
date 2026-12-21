/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Matches a single file or folder name against a wildcard pattern ("*" any run of
 * characters, "?" one character; everything else is literal). Names only, never paths.
 * Not in this file: Walking folders (handlers/listPathsWalk.js) and copying (handlers/copyPathHandler.js).
 * Key dependencies: none (fs.globSync is experimental in the bundled Node 22.16 runtime).
 * See also: action-runner/handlers/listPathsWalk.js, action-runner/handlers/copyPathHandler.js
 */

const PATH_SEPARATOR = /[\\/]/;
const REGEX_SPECIAL_CHARACTERS = /[.*+?^${}()|[\]\\]/g;

function hasPathSeparator(text) {
  return PATH_SEPARATOR.test(text);
}

function toRegexSource(pattern) {
  return Array.from(pattern)
    .map((character) => {
      if (character === "*") {
        return ".*";
      }
      if (character === "?") {
        return ".";
      }
      return character.replace(REGEX_SPECIAL_CHARACTERS, "\\$&");
    })
    .join("");
}

/** Returns `(name) => boolean` matching the whole name. Case-insensitive unless `caseSensitive`. */
function buildNameMatcher(pattern, caseSensitive = false) {
  const regex = new RegExp(`^${toRegexSource(pattern)}$`, caseSensitive ? "su" : "isu");
  return (name) => regex.test(name);
}

/** Returns `(name) => boolean` that is true when any pattern matches. An empty list matches nothing. */
function buildAnyNameMatcher(patterns, caseSensitive = false) {
  const matchers = patterns.map((pattern) => buildNameMatcher(pattern, caseSensitive));
  return (name) => matchers.some((matches) => matches(name));
}

module.exports = {
  hasPathSeparator,
  buildNameMatcher,
  buildAnyNameMatcher,
};
