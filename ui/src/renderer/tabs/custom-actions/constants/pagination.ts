// Mirrors commands/action-runner/handlers/apiPagination.js: keep the keys, values and limits in sync.

export const PAGINATE_TYPES = ["token", "link"] as const;
export type PaginateType = (typeof PAGINATE_TYPES)[number];

export const PAGINATE_KEYS = [
  "type",
  "tokenPath",
  "tokenParam",
  "tokenIn",
  "itemsPath",
  "stopPath",
  "maxPages",
  "onMaxPages",
] as const;
export type PaginateKey = (typeof PAGINATE_KEYS)[number];

export const TOKEN_ONLY_KEYS: readonly PaginateKey[] = ["tokenPath", "tokenParam", "tokenIn"];
export const PAGINATE_PATH_KEYS: readonly PaginateKey[] = ["tokenPath", "tokenParam", "itemsPath", "stopPath"];
export const TOKEN_IN_VALUES = ["query", "body"] as const;
export const ON_MAX_PAGES_VALUES = ["fail", "stop"] as const;

export const DEFAULT_MAX_PAGES = 100;
export const MAX_PAGES_LIMIT = 1000;

/** Added when "Paginate" is turned on (Jira-style next token). */
export const DEFAULT_NEW_PAGINATE = {
  type: "token",
  tokenPath: "nextPageToken",
  tokenParam: "nextPageToken",
} as const;

export const PAGINATE_TYPE_HINTS: Record<PaginateType, string> = {
  token: "Read the next page's token from each response and send it back (e.g. Jira nextPageToken)",
  link: 'Follow the Link header\'s rel="next" URL (e.g. GitHub); only links on the same origin are followed',
};

export const PAGINATE_LABELS: Record<PaginateKey, string> = {
  type: "Pagination type",
  tokenPath: "Token path",
  tokenParam: "Token parameter",
  tokenIn: "Send token in",
  itemsPath: "Items path",
  stopPath: "Stop when true",
  maxPages: "Max pages",
  onMaxPages: "When max pages is reached",
};
