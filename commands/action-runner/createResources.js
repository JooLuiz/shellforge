/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Lazily creates and disposes the shared Puppeteer browser/page used by action steps.
 * Not in this file: CLI parsing, config loading, and step execution (action-runner.js).
 * Key dependencies: utils createPuppeteerBrowser factory.
 * See also: action-runner/action-runner.js, action-runner/runSteps.js
 */

const { createPuppeteerBrowser } = require("../../utils");

const DEFAULT_VIEWPORT = {
  width: 1540,
  height: 700,
};

function toErrorMessage(error) {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

function isConnectedBrowser(browserInstance) {
  return Boolean(
    browserInstance &&
      typeof browserInstance.isConnected === "function" &&
      browserInstance.isConnected()
  );
}

function createResources(
  isVerboseMode,
  loggerInfo,
  browserFactory = createPuppeteerBrowser,
  browserLaunchOverrides = {}
) {
  let browserInstance = null;
  let pageInstance = null;

  async function getBrowser() {
    if (!isConnectedBrowser(browserInstance)) {
      try {
        browserInstance = await browserFactory(
          isVerboseMode,
          () => {
            browserInstance = null;
            pageInstance = null;
          },
          browserLaunchOverrides
        );
      } catch (error) {
        throw new Error(
          `[Action Runner] Failed to initialize browser. ${toErrorMessage(error)}`,
          { cause: error },
        );
      }
      pageInstance = null;
    }

    if (!browserInstance || typeof browserInstance.newPage !== "function") {
      throw new Error(
        "[Action Runner] Browser launch failed. Browser instance is unavailable."
      );
    }

    return browserInstance;
  }

  async function getPage() {
    if (
      pageInstance &&
      typeof pageInstance.isClosed === "function" &&
      !pageInstance.isClosed()
    ) {
      return pageInstance;
    }

    const browser = await getBrowser();
    if (!browser || typeof browser.newPage !== "function") {
      throw new Error(
        "[Action Runner] Browser page creation failed. Browser instance is invalid."
      );
    }

    pageInstance = await browser.newPage();
    await pageInstance.setViewport(DEFAULT_VIEWPORT);
    loggerInfo("Opened Default Browser");
    return pageInstance;
  }

  function setPage(nextPage) {
    pageInstance = nextPage;
  }

  async function closeBrowser() {
    if (isConnectedBrowser(browserInstance)) {
      await browserInstance.close();
    }

    browserInstance = null;
    pageInstance = null;
  }

  async function dispose() {
    await closeBrowser();
  }

  return {
    getBrowser,
    getPage,
    setPage,
    closeBrowser,
    dispose,
  };
}

module.exports = {
  createResources,
  isConnectedBrowser,
};
