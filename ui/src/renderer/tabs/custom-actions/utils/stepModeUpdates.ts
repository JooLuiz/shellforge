import type { ActionStep } from "../../../../shared/types";

// Pure updaters for the mode toggles in the step details panel (forEach, shell, ifElse / while).

/** Steps with an ifElse-style condition (single or combined), edited by ConditionStepEditor. */
export const CONDITION_STEP_ACTIONS: ReadonlySet<string> = new Set(["ifElse", "while"]);

export const FOR_EACH_MODES = [
  { key: "list", label: "Iterate over list" },
  { key: "count", label: "Repeat N times" },
] as const;

export const SHELL_MODES = [
  { key: "command", label: "Single command" },
  { key: "commands", label: "Multiple commands" },
] as const;

export const IF_ELSE_MODES = [
  { key: "single", label: "Single condition" },
  { key: "combined", label: "Combined (JSON)" },
] as const;

const IF_ELSE_LEAF_KEYS = ["left", "operator", "right", "flags"] as const;

export function applyForEachMode(step: ActionStep, selectedKey: string): ActionStep {
  const next = { ...step };
  if (selectedKey === "count") {
    delete next.list;
    if (next.count === undefined) {
      next.count = 1;
    }
  } else {
    delete next.count;
    if (!Array.isArray(next.list)) {
      next.list = [];
    }
  }
  return next;
}

export function applyShellMode(step: ActionStep, selectedKey: string): ActionStep {
  const next = { ...step };
  if (selectedKey === "commands") {
    delete next.command;
    if (!Array.isArray(next.commands)) {
      next.commands = [];
    }
  } else {
    delete next.commands;
    if (typeof next.command !== "string") {
      next.command = "";
    }
  }
  return next;
}

export function getIfElseMode(step: ActionStep): "single" | "combined" {
  return step.condition !== undefined ? "combined" : "single";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function pickLeaf(source: Record<string, unknown>): Record<string, unknown> {
  const leaf: Record<string, unknown> = {};
  IF_ELSE_LEAF_KEYS.forEach((key) => {
    if (source[key] !== undefined) {
      leaf[key] = source[key];
    }
  });
  return leaf;
}

/** First rule reached through and/or, skipping not branches (which would invert it). */
function findFirstLeaf(node: unknown): Record<string, unknown> | undefined {
  if (!isRecord(node)) {
    return undefined;
  }

  const group = Array.isArray(node.and) ? node.and : Array.isArray(node.or) ? node.or : undefined;
  if (group) {
    for (const childNode of group) {
      const leaf = findFirstLeaf(childNode);
      if (leaf) {
        return leaf;
      }
    }
    return undefined;
  }

  return node.operator !== undefined || node.left !== undefined ? pickLeaf(node) : undefined;
}

/** True when going back to a single condition keeps the whole tree (one rule, maybe inside and/or). */
export function isLosslessSingleConversion(condition: unknown): boolean {
  if (!isRecord(condition)) {
    return false;
  }

  const group = Array.isArray(condition.and) ? condition.and : Array.isArray(condition.or) ? condition.or : undefined;
  if (group) {
    return group.length === 1 && isLosslessSingleConversion(group[0]);
  }

  return condition.not === undefined;
}

/** Single-condition keys left on a step that also has "condition" (the runner rejects that). */
export function getIfElseFlatFields(step: ActionStep): string[] {
  return IF_ELSE_LEAF_KEYS.filter((key) => step[key] !== undefined);
}

export function removeIfElseFlatFields(step: ActionStep): ActionStep {
  const next = { ...step };
  IF_ELSE_LEAF_KEYS.forEach((key) => delete next[key]);
  return next;
}

/**
 * Single → combined wraps the current condition in { and: [ ... ] }.
 * Combined → single keeps the first rule of an and/or group that is not inside a "not" (other rules
 * are dropped) or starts a new "equals" condition. Stray single-condition fields are removed first.
 * The editor asks first unless isLosslessSingleConversion.
 */
export function applyIfElseMode(step: ActionStep, selectedKey: string): ActionStep {
  const next: ActionStep = { ...step };

  if (selectedKey === "combined") {
    if (next.condition !== undefined) {
      return next;
    }
    const leaf = pickLeaf(next);
    IF_ELSE_LEAF_KEYS.forEach((key) => delete next[key]);
    const firstRule = Object.keys(leaf).length > 0 ? leaf : { left: "", operator: "eq", right: "" };
    next.condition = { and: [firstRule] };
    return next;
  }

  if (next.condition === undefined) {
    return next;
  }

  const leaf = findFirstLeaf(next.condition) ?? { left: "", operator: "eq", right: "" };
  delete next.condition;
  return { ...removeIfElseFlatFields(next), ...leaf };
}
