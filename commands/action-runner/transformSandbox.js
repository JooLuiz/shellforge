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
 * Role: Runs a transform step's JS expression in a fresh node:vm context and returns plain data.
 * Data crosses the realm boundary only as JSON strings (context in, result or error out), so the
 * expression never receives a host object (which would expose the host Function constructor and
 * `process`), and the host never reads a vm object (whose getters or toJSON would run without the
 * timeout). This guards against mistakes in the user's own config; node:vm is not a security
 * boundary against hostile code.
 * Not in this file: Step validation (transformStepValidator.js) and storing the result (transformHandler.js).
 * Key dependencies: node:vm.
 * See also: action-runner/handlers/transformHandler.js
 */

const vm = require("node:vm");

const DEFAULT_TIMEOUT_MS = 1000;
const MAX_TIMEOUT_MS = 10000;
const SCRIPT_FILENAME = "transform";
const TIMEOUT_ERROR_CODE = "ERR_SCRIPT_EXECUTION_TIMEOUT";

// Runs inside the vm before the expression. It keeps references to the built-ins it needs, so an
// expression that reassigns JSON or Map cannot change how its own result is checked, and it defines
// __runTransform as a fixed global. The return value is always a JSON string built in the vm.
const SETUP_SOURCE = `"use strict";
(() => {
  const stringify = JSON.stringify;
  const parse = JSON.parse;
  const MapType = Map;
  const SetType = Set;
  const toText = String;

  globalThis.context = parse(globalThis.__contextJson);
  delete globalThis.__contextJson;

  function rejectUnsupported(_key, entry) {
    if (entry instanceof MapType || entry instanceof SetType) {
      throw new TypeError("Map and Set results are not supported; convert them to an array or object");
    }
    return entry;
  }

  function toResultJson(value) {
    if (value === undefined) {
      throw new TypeError("expression returned undefined (an arrow function or IIFE body needs a return)");
    }
    if (typeof value === "function") {
      throw new TypeError("expression returned a function");
    }
    if (value !== null && typeof value === "object" && typeof value.then === "function") {
      throw new TypeError("expression returned a Promise; async expressions are not supported");
    }
    const resultJson = stringify(value, rejectUnsupported);
    if (typeof resultJson !== "string") {
      throw new TypeError("expression result is not JSON-serializable");
    }
    return resultJson;
  }

  function describeError(error) {
    try {
      const isErrorLike = error !== null && typeof error === "object";
      const name = isErrorLike && error.name ? toText(error.name) : "Error";
      const message = isErrorLike ? toText(error.message) : toText(error);
      return [name, message];
    } catch {
      return ["Error", "expression threw a value that cannot be described"];
    }
  }

  Object.defineProperty(globalThis, "__runTransform", {
    value: (evaluate) => {
      try {
        return stringify({ ok: true, resultJson: toResultJson(evaluate()) });
      } catch (error) {
        const [name, message] = describeError(error);
        return stringify({ ok: false, name, message });
      }
    },
    writable: false,
    configurable: false,
    enumerable: false,
  });
})();`;

/** Drops trailing whitespace and one trailing ";", which users often add to a single expression. */
function normalizeExpression(expression) {
  return expression.trimEnd().replace(/;$/, "");
}

/** The exact source compiled and run for an expression; also used to check syntax at validation. */
function wrapExpression(expression) {
  return `"use strict";\n__runTransform(() => (\n${normalizeExpression(expression)}\n));`;
}

function compileExpression(expression) {
  return new vm.Script(wrapExpression(expression), { filename: SCRIPT_FILENAME });
}

// "afterEvaluate" runs the expression's promise callbacks inside the timeout too. Caveat: Node aborts
// the process if that timeout fires inside a promise callback while async hooks are enabled
// (node:test, AsyncLocalStorage on Node 22). The action-runner does not enable them; keep it that way.
function createSandbox(contextJson) {
  const sandbox = Object.create(null);
  sandbox.__contextJson = contextJson;

  return vm.createContext(sandbox, {
    codeGeneration: { strings: false, wasm: false },
    microtaskMode: "afterEvaluate",
  });
}

function resolveTimeoutMs(timeoutMs) {
  return Number.isInteger(timeoutMs) && timeoutMs > 0 ? Math.min(timeoutMs, MAX_TIMEOUT_MS) : DEFAULT_TIMEOUT_MS;
}

function transformError(message, cause) {
  return new Error(`[Action Runner] transform: ${message}`, cause ? { cause } : undefined);
}

// Validation normally reports syntax errors first; this keeps the prefix for callers that skip it.
function compileForRun(expression) {
  try {
    return compileExpression(expression);
  } catch (error) {
    throw transformError(`${error.name}: ${error.message}`, error);
  }
}

/** Runs a compiled script; `timeoutMessage` describes a timeout in this phase (setup or expression). */
function runScript(script, sandboxContext, timeoutMs, timeoutMessage) {
  try {
    return script.runInContext(sandboxContext, { timeout: timeoutMs, filename: SCRIPT_FILENAME });
  } catch (error) {
    // Only the timeout reaches here: the vm turns every other error into the outcome string.
    if (error?.code === TIMEOUT_ERROR_CODE) {
      throw transformError(timeoutMessage, error);
    }

    throw transformError(`${error.name}: ${error.message}`, error);
  }
}

/** The context as JSON; a BigInt, a circular reference or a throwing toJSON fails the step clearly. */
function serializeContext(contextData) {
  let contextJson;
  try {
    contextJson = JSON.stringify(contextData ?? {});
  } catch (error) {
    throw transformError(`context is not JSON-serializable: ${error?.message ?? String(error)}`, error);
  }

  if (typeof contextJson !== "string") {
    throw transformError("context is not JSON-serializable: it has no JSON form");
  }
  return contextJson;
}

/** Evaluates `expression` against a JSON copy of `contextData` and returns host-realm plain data. */
function runTransformExpression(expression, contextData, timeoutMs) {
  const effectiveTimeoutMs = resolveTimeoutMs(timeoutMs);
  const expressionScript = compileForRun(expression);
  const sandboxContext = createSandbox(serializeContext(contextData));

  // Setup and expression share one budget, so a step never runs longer than timeoutMs.
  const setupStartedAt = performance.now();
  runScript(
    new vm.Script(SETUP_SOURCE, { filename: "transform-setup" }),
    sandboxContext,
    effectiveTimeoutMs,
    `context too large to load within ${effectiveTimeoutMs} ms`
  );
  const remainingMs = Math.max(1, Math.ceil(effectiveTimeoutMs - (performance.now() - setupStartedAt)));

  const outcomeJson = runScript(
    expressionScript,
    sandboxContext,
    remainingMs,
    `expression timed out after ${effectiveTimeoutMs} ms`
  );

  // The vm always returns a string; anything else is never inspected, as reading it could run vm code.
  if (typeof outcomeJson !== "string") {
    throw transformError("expression produced an unreadable result");
  }

  const outcome = JSON.parse(outcomeJson);

  if (!outcome.ok) {
    throw transformError(`${outcome.name}: ${outcome.message}`);
  }

  return JSON.parse(outcome.resultJson);
}

module.exports = {
  DEFAULT_TIMEOUT_MS,
  MAX_TIMEOUT_MS,
  normalizeExpression,
  wrapExpression,
  compileExpression,
  runTransformExpression,
};
