/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

const consts = {
  identification: {
    scheduler: "[Scheduler]",
    actionRunner: "[Action Runner]",
    getArgValue: "[Utils - Get Arg Value]",
    convertCSVToJson: "[Utils - Convert CSV To Json]",
    saveNewFile: "[Utils - Write In File]",
    createPuppeteerBrowser: "[Utils - Create Puppeteer Browser]"
  },
  missingActionMsg: "Missing action to be performed",
  missingConfigMsg: "Missing Configuration",
  failedToFindArguments: "Failed to find argument"
};

module.exports = {
  consts,
};
