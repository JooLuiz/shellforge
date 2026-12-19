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
 * Role: Validates apiRequest fields: basic auth, "form" (form-encoded body) and the save options
 * ("saveTo", or "saveToDir" + "fileName").
 * Not in this file: "paginate" (apiPaginateValidator.js) and "secret"/"secretPaths" (stepFieldValidators.js).
 * Key dependencies: apiRequestBuild and apiSaveTo helpers, stepFieldValidators.formatStepError.
 * See also: ui/src/renderer/tabs/custom-actions/utils/apiRequestStepValidation.ts
 */

const { formatStepError } = require("./stepFieldValidators");
const {
  METHODS_WITHOUT_BODY,
  findFormContentTypeIssue,
  hasFormConfig,
  isFormPlaceholder,
  isFormValue,
  isPlainObject,
} = require("./handlers/apiRequestBuild");
const { SAVE_KEYS, findFileNameIssue, hasSaveTarget } = require("./handlers/apiSaveTo");

function readMethod(step) {
  return (typeof step.method === "string" ? step.method : "GET").toUpperCase();
}

function findAuthIssue(step) {
  if (step.auth?.type !== "basic") {
    return null;
  }

  const hasUsername = typeof step.auth.username === "string" && step.auth.username.length > 0;
  const hasPassword = typeof step.auth.password === "string" && step.auth.password.length > 0;

  return hasUsername && hasPassword ? null : 'apiRequest with auth.type "basic" requires "auth.username" and "auth.password"';
}

/**
 * `form` is an object of fields or one {{context.*}}/{{env.*}} placeholder; a placeholder's fields are
 * checked when the step runs. An empty `form` ({}) is treated as not set, so it never conflicts
 * with "body", the method or the headers.
 */
function findFormIssue(step) {
  if (step.form === undefined) {
    return null;
  }

  if (!isPlainObject(step.form) && !isFormPlaceholder(step.form)) {
    return '"form" must be an object of field names and values, e.g. { "grant_type": "refresh_token" }, or one {{context.*}}/{{env.*}} placeholder';
  }

  if (isPlainObject(step.form)) {
    const invalidField = Object.keys(step.form).find((fieldName) => !isFormValue(step.form[fieldName]));
    if (invalidField !== undefined) {
      return `"form.${invalidField}" must be a string, number, boolean or a list of them`;
    }
  }

  if (!hasFormConfig(step)) {
    return null;
  }

  if (step.body !== undefined) {
    return '"form" and "body" can\'t be used together; use one of them';
  }

  const method = readMethod(step);
  if (METHODS_WITHOUT_BODY.includes(method)) {
    return `"form" requires a method that sends a body (not ${METHODS_WITHOUT_BODY.join(", ")})`;
  }

  // A Content-Type with a template is checked when the step runs, after interpolation.
  return findFormContentTypeIssue(step.headers, { skipTemplates: true });
}

function findSaveFieldTypeIssue(step) {
  const invalidKey = SAVE_KEYS.find((key) => {
    const value = step[key];
    return value !== undefined && (typeof value !== "string" || value.trim().length === 0);
  });

  return invalidKey === undefined ? null : `"${invalidKey}" must be a non-empty string`;
}

function findSaveCombinationIssue(step) {
  if (step.saveTo !== undefined && step.saveToDir !== undefined) {
    return '"saveTo" and "saveToDir" can\'t be used together; use "saveTo" for a full path or "saveToDir" with "fileName"';
  }

  if (step.saveTo !== undefined && step.fileName !== undefined) {
    return '"fileName" only applies to "saveToDir" ("saveTo" is already the full file path)';
  }

  if (step.saveToDir !== undefined && step.fileName === undefined) {
    return '"saveToDir" requires "fileName"';
  }

  if (step.fileName !== undefined && step.saveToDir === undefined) {
    return '"fileName" requires "saveToDir"';
  }

  return null;
}

function findSaveConflictIssue(step) {
  if (step.paginate !== undefined) {
    return '"paginate" can\'t be used with "saveTo" or "saveToDir"';
  }

  // "secret"/"secretPaths" are allowed: they mask the error body stored or reported when nothing is saved.
  if (readMethod(step) === "HEAD") {
    return '"saveTo" and "saveToDir" can\'t be used with method HEAD (it returns no body)';
  }

  return null;
}

function findSaveIssue(step) {
  if (!hasSaveTarget(step)) {
    return null;
  }

  const issue = findSaveFieldTypeIssue(step) ?? findSaveCombinationIssue(step) ?? findSaveConflictIssue(step);
  if (issue) {
    return issue;
  }

  // A name with a template is checked when the step runs, after interpolation.
  if (step.fileName !== undefined && !step.fileName.includes("{{")) {
    return findFileNameIssue(step.fileName);
  }

  return null;
}

function validateApiRequestStep(step, actionName, stepIndex) {
  const issue = findAuthIssue(step) ?? findFormIssue(step) ?? findSaveIssue(step);

  if (issue) {
    throw new Error(formatStepError(actionName, stepIndex, issue));
  }
}

module.exports = {
  validateApiRequestStep,
};
