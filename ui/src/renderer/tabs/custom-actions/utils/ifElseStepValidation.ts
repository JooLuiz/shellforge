import type { ActionStep, StepPath } from "../../../../shared/types";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import { isValidIfElseLeftOperand } from "./ifElseConditionUtils";
import {
  IF_ELSE_OPERATORS,
  REGEX_FLAGS_PATTERN,
  isIfElseOperator,
  isPathOperator,
  operatorNeedsRight,
} from "./ifElseOperators";

// Mirrors commands/action-runner/ifElseValidator.js. Leaf issues of the single-condition form are
// reported on left/operator/right/flags; issues inside a combined "condition" tree on "condition".

const GROUP_KEYS = ["and", "or", "not"] as const;
const LEAF_KEYS = new Set(["left", "operator", "right", "flags"]);
const FLAT_KEYS = ["left", "operator", "right", "flags"] as const;

interface LeafIssue {
  fieldKey: "left" | "operator" | "right" | "flags";
  message: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasTemplate(value: unknown): boolean {
  return typeof value === "string" && value.includes("{{");
}

function validateLeftOperand(leaf: Record<string, unknown>, operator: string): LeafIssue[] {
  const left = typeof leaf.left === "string" ? leaf.left : "";

  if (isPathOperator(operator)) {
    return left.trim().length > 0
      ? []
      : [{ fieldKey: "left", message: 'ifElse "Path" must not be empty.' }];
  }

  return isValidIfElseLeftOperand(left)
    ? []
    : [
        {
          fieldKey: "left",
          message: 'ifElse "Compare value" must be a single {{context.*}}, {{env.*}} or {{date.*}} placeholder.',
        },
      ];
}

function validateRightOperand(leaf: Record<string, unknown>, operator: string): LeafIssue[] {
  if (!operatorNeedsRight(operator)) {
    return [];
  }

  const hasText = typeof leaf.right === "string" && leaf.right.trim().length > 0;
  const isList = operator === "in" && Array.isArray(leaf.right) && leaf.right.length > 0;

  return hasText || isList
    ? []
    : [
        {
          fieldKey: "right",
          message:
            'ifElse requires a value in "Compare against" unless operator is "Exists", "File exists" or "Folder exists".',
        },
      ];
}

function validateMatchesFields(leaf: Record<string, unknown>, operator: string): LeafIssue[] {
  const issues: LeafIssue[] = [];
  const flags = leaf.flags;

  if (flags !== undefined) {
    if (operator !== "matches") {
      issues.push({ fieldKey: "flags", message: 'ifElse "Regex flags" are only used with "Matches regex".' });
    } else if (typeof flags !== "string" || (!hasTemplate(flags) && !REGEX_FLAGS_PATTERN.test(flags))) {
      issues.push({ fieldKey: "flags", message: 'ifElse "Regex flags" may only use i, m, s, u (each once).' });
    }
  }

  // A placeholder in the pattern or the flags is only known at run time (the runner skips this check too).
  const isStaticRegex =
    operator === "matches" && typeof leaf.right === "string" && !hasTemplate(leaf.right) && !hasTemplate(flags);

  if (isStaticRegex && issues.length === 0) {
    try {
      new RegExp(String(leaf.right), typeof flags === "string" ? flags : "");
    } catch {
      issues.push({ fieldKey: "right", message: 'ifElse "Compare against" is not a valid regex.' });
    }
  }

  return issues;
}

function validateLeaf(leaf: Record<string, unknown>): LeafIssue[] {
  const operator = typeof leaf.operator === "string" ? leaf.operator : "";

  if (!isIfElseOperator(operator)) {
    return [
      ...validateLeftOperand(leaf, operator),
      { fieldKey: "operator", message: `ifElse operator must be one of: ${IF_ELSE_OPERATORS.join(", ")}.` },
    ];
  }

  return [
    ...validateLeftOperand(leaf, operator),
    ...validateRightOperand(leaf, operator),
    ...validateMatchesFields(leaf, operator),
  ];
}

/** Returns messages for a combined condition node, prefixed with the node path (e.g. condition.and.2). */
function validateConditionNode(node: unknown, nodePath: string): string[] {
  if (!isRecord(node)) {
    return [`${nodePath} must be an object.`];
  }

  const keys = Object.keys(node);
  const unknownKey = keys.find(
    (key) => !LEAF_KEYS.has(key) && !(GROUP_KEYS as readonly string[]).includes(key),
  );
  if (unknownKey) {
    return [`${nodePath} has unknown key "${unknownKey}".`];
  }

  const groupKeys = GROUP_KEYS.filter((groupKey) => node[groupKey] !== undefined);
  const hasLeafKeys = keys.some((key) => LEAF_KEYS.has(key));
  if (groupKeys.length > 1 || (groupKeys.length === 1 && hasLeafKeys)) {
    return [`${nodePath} must have exactly one of "and", "or", "not", or be a single condition.`];
  }

  const [groupKey] = groupKeys;
  if (groupKey === "not") {
    return validateConditionNode(node.not, `${nodePath}.not`);
  }

  if (groupKey) {
    const children = node[groupKey];
    if (!Array.isArray(children) || children.length === 0) {
      return [`${nodePath} "${groupKey}" must be a non-empty array of conditions.`];
    }
    return children.flatMap((child, childIndex) =>
      validateConditionNode(child, `${nodePath}.${groupKey}.${childIndex + 1}`),
    );
  }

  return validateLeaf(node).map((issue) => `${nodePath}: ${issue.message}`);
}

export function validateIfElseStepFields(
  step: ActionStep,
  stepPath: StepPath,
): ActionEditorValidationIssue[] {
  if (step.condition === undefined) {
    return validateLeaf(step).map((issue) => ({ stepPath, ...issue }));
  }

  const flatKey = FLAT_KEYS.find((key) => step[key] !== undefined);
  if (flatKey) {
    return [
      {
        stepPath,
        fieldKey: "condition",
        message: `ifElse uses either a combined condition or a single condition, not both (found "${flatKey}").`,
      },
    ];
  }

  return validateConditionNode(step.condition, "condition").map((message) => ({
    stepPath,
    fieldKey: "condition",
    message: `ifElse ${message}`,
  }));
}
