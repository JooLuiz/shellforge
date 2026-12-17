// The ifElse "Compare against" field is a text input, but "in" also accepts a list literal
// (e.g. ["dev", "prod"]). These helpers keep a list a list when it is shown and edited.

function parseJsonArray(text: string): unknown[] | undefined {
  const trimmedText = text.trim();
  if (!trimmedText.startsWith("[")) {
    return undefined;
  }

  try {
    const parsedValue: unknown = JSON.parse(trimmedText);
    return Array.isArray(parsedValue) ? parsedValue : undefined;
  } catch {
    return undefined;
  }
}

/** For "in", text that is a JSON list is stored as that list; anything else is stored as text. */
export function parseRightInput(text: string, operator: string): unknown {
  if (operator !== "in") {
    return text;
  }

  return parseJsonArray(text) ?? text;
}

export function formatRightForDisplay(right: unknown): string {
  return Array.isArray(right) ? JSON.stringify(right) : String(right ?? "");
}

/** Only "in" takes a list: other operators get it back as its JSON text so nothing is lost. */
export function normalizeRightForOperator(right: unknown, nextOperator: string): unknown {
  if (Array.isArray(right)) {
    return nextOperator === "in" ? right : JSON.stringify(right);
  }

  return typeof right === "string" ? right : "";
}
