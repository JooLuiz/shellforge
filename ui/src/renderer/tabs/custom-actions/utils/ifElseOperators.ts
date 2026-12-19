// Keep in sync with commands/action-runner/conditionOperators.js.
export const IF_ELSE_OPERATORS = [
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "exists",
  "contains",
  "in",
  "matches",
  "fileExists",
  "dirExists",
] as const;

export type IfElseOperator = (typeof IF_ELSE_OPERATORS)[number];

export const IF_ELSE_OPERATOR_LABELS: Record<IfElseOperator, string> = {
  eq: "Equals to",
  neq: "Not equal to",
  gt: "Greater than",
  gte: "Greater or equals to",
  lt: "Less than",
  lte: "Less or equal to",
  exists: "Exists",
  contains: "Contains",
  in: "Is one of",
  matches: "Matches regex",
  fileExists: "File exists",
  dirExists: "Folder exists",
};

const OPERATORS_WITHOUT_RIGHT = new Set<string>(["exists", "fileExists", "dirExists"]);
const PATH_OPERATORS = new Set<string>(["fileExists", "dirExists"]);

// Mirrors REGEX_FLAGS_PATTERN in conditionOperators.js: i, m, s, u, each at most once.
export const REGEX_FLAGS_PATTERN = /^(?!.*(.).*\1)[imsu]*$/;

export function isIfElseOperator(value: string): value is IfElseOperator {
  return (IF_ELSE_OPERATORS as readonly string[]).includes(value);
}

export function operatorNeedsRight(operator: string): boolean {
  return !OPERATORS_WITHOUT_RIGHT.has(operator);
}

/** Path operators take any text (usually a path with placeholders) as the left value. */
export function isPathOperator(operator: string): boolean {
  return PATH_OPERATORS.has(operator);
}
