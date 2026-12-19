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
 * Role: Handles the "type" browser step (focus selector and type a value).
 * Not in this file: Click orchestration or selector resilience polling.
 * Key dependencies: pageContext.waitForSelectorSafe, browserCommon helpers.
 * See also: action-runner/handlers/browserHandlers/index.js
 */

const { waitForSelectorSafe, pollFrameForSelector } = require("../../pageContext");
const {
  getBrowserPageFromResources,
  prepareForSelectorAction,
} = require("./browserCommon");

/**
 * With "retry", a failed attempt may have typed part of the value, so every attempt first selects
 * the field's whole content and deletes it with a real Backspace (frameworks see the change).
 * `context` is the page or frame holding the field; `keyboard` is always the page's keyboard.
 */
async function clearFieldForRetry(context, selector, keyboard) {
  const hadContent = await context.$eval(selector, (element) => {
    if (typeof element.select === "function" && typeof element.value === "string") {
      const hasValue = element.value.length > 0;
      element.select();
      return hasValue;
    }

    if (element.isContentEditable) {
      const hasText = (element.textContent ?? "").length > 0;
      window.getSelection()?.selectAllChildren(element);
      return hasText;
    }

    return false;
  });

  if (hadContent) {
    await keyboard.press("Backspace");
  }
}

async function handleType(resources, step, logInfo) {
  const { browser, page: existingPage } = await getBrowserPageFromResources(resources);
  const clearsFirst = Boolean(step.retry);

  if (step.iframe) {
    const { frame } = await pollFrameForSelector(browser, existingPage, step.selector, step, logInfo);
    await frame.focus(step.selector);
    if (clearsFirst) {
      await clearFieldForRetry(frame, step.selector, existingPage.keyboard);
    }
    await frame.type(step.selector, step.value, { delay: step.delay ?? 10 });
    resources.setPage(existingPage);
    logInfo(`Typed into ${step.selector} inside iframe ${step.iframe}`);
    return null;
  }

  let page = await prepareForSelectorAction(browser, existingPage, step, logInfo);
  page = await waitForSelectorSafe(browser, page, step.selector, step, logInfo);

  await page.focus(step.selector);
  if (clearsFirst) {
    await clearFieldForRetry(page, step.selector, page.keyboard);
  }
  await page.keyboard.type(step.value, { delay: step.delay ?? 10 });

  resources.setPage(page);
  logInfo(`Typed into ${step.selector}`);
  return null;
}

module.exports = {
  handleType,
};
