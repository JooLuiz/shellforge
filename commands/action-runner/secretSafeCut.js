/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Picks where a long piece of text can be cut so that no secret is split in two (each
 * piece is masked on its own, so a split secret would be printed unmasked) and no character
 * outside the Basic Multilingual Plane (a surrogate pair) is broken.
 * Not in this file: The secret list (secretRegistry.js) and the line splitting (handlers/shellLineSplitter.js).
 * Key dependencies: none.
 * See also: action-runner/handlers/shellLineSplitter.js
 */

function isHighSurrogate(charCode) {
  return charCode >= 0xd800 && charCode <= 0xdbff;
}

/** The first occurrence of `secret` that starts before `cut` and ends after it, or -1. */
function findStraddlingStart(text, secret, cut) {
  let start = text.indexOf(secret, Math.max(0, cut - secret.length + 1));

  while (start !== -1 && start < cut) {
    if (start + secret.length > cut) {
      return start;
    }
    start = text.indexOf(secret, start + 1);
  }

  return -1;
}

function splitsSurrogatePair(text, cut) {
  return cut > 1 && isHighSurrogate(text.charCodeAt(cut - 1));
}

/** Moves the cut forward past every secret (and surrogate pair) it splits; returns the new cut. */
function moveForwardPastSecrets(text, cut, secrets) {
  let forwardCut = cut;
  let moved = true;

  while (moved) {
    moved = false;

    // Forward only: moving back here could split the secret just passed.
    if (forwardCut < text.length && splitsSurrogatePair(text, forwardCut)) {
      forwardCut += 1;
      moved = true;
    }

    for (const secret of secrets) {
      const start = findStraddlingStart(text, secret, forwardCut);

      if (start !== -1) {
        forwardCut = start + secret.length;
        moved = true;
      }
    }
  }

  return forwardCut;
}

/**
 * Returns where to cut `text` near `index` (`text.slice(0, cut)` + `text.slice(cut)`), > 0, or
 * -1 when more text is needed first. The cut moves back to the start of any secret it would
 * split. When that reaches a secret starting at 0 (longer than `index`), it moves forward past
 * the end of every secret it splits instead; if fewer characters than the longest secret follow
 * that cut, a secret may still be arriving, so it returns -1. `secrets` must be longest first.
 */
function findSafeCut(text, index, secrets) {
  let cut = index;
  let moved = true;

  while (moved) {
    moved = false;

    if (splitsSurrogatePair(text, cut)) {
      cut -= 1;
      moved = true;
    }

    for (const secret of secrets) {
      const start = findStraddlingStart(text, secret, cut);

      if (start === 0) {
        const forwardCut = moveForwardPastSecrets(text, secret.length, secrets);
        const lookahead = secrets.length > 0 ? secrets[0].length : 0;
        return text.length - forwardCut < lookahead ? -1 : forwardCut;
      }

      if (start > 0) {
        cut = start;
        moved = true;
      }
    }
  }

  return cut;
}

module.exports = {
  findSafeCut,
};
