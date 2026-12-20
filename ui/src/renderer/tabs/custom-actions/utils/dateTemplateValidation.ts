// Mirrors commands/action-runner/dateTemplate.js: {{date.*}} takes one of a fixed set of keys and
// never a "?? default" (a date value always exists).

export const DATE_TEMPLATE_KEYS = ["now", "localNow", "today", "time", "timestamp"] as const;

const DATE_TEMPLATE_REGEX = /\{\{\s*date\.([^}]+)\s*\}\}/g;
const DATE_KEY_SET: ReadonlySet<string> = new Set(DATE_TEMPLATE_KEYS);
const DEFAULT_SEPARATOR = "??";

/** Message for the first invalid {{date.*}} template in a string, or null. */
export function findDateTemplateIssue(text: string): string | null {
  for (const [templateText, rawExpression] of text.matchAll(DATE_TEMPLATE_REGEX)) {
    if (rawExpression.includes(DEFAULT_SEPARATOR)) {
      return `"${templateText}": date values always exist; remove the ?? default.`;
    }

    if (!DATE_KEY_SET.has(rawExpression.trim())) {
      return `Unknown date value in "${templateText}": use now, localNow, today, time or timestamp.`;
    }
  }

  return null;
}
