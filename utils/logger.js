/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

function log(data, type = "info") {
  if (type == "info") {
    console.log("[INFO] - " + data);
  } else if (type == "error") {
    console.error("[ERROR] - " + data);
  } else if (type == "warn") {
    console.warn("[WARN] - " + data);
  } else if (type == "debug") {
    console.log("[DEBUG] - " + data);
  }
}

function buildLogMessage(identification, data){
  return identification + " - " + data
}

function logger(type, identification) {
  return (data) => {
    if (type == "error" || type == "warn" || type == "debug") {
      log(buildLogMessage(identification, data), type);
    } else {
      log(buildLogMessage(identification, data));
    }
  }
}

module.exports = {
  logger,
};
