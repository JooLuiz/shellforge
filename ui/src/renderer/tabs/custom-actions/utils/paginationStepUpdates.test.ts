import { describe, expect, it } from "vitest";
import type { ActionStep } from "../../../../shared/types";
import { setPaginateEnabled, setPaginateField } from "./paginationStepUpdates";

const api: ActionStep = { action: "apiRequest", url: "https://x.test/items" };
const withToken: ActionStep = {
  ...api,
  paginate: { type: "token", tokenPath: "nextPageToken", tokenParam: "nextPageToken", tokenIn: "body" },
};

describe("setPaginateEnabled", () => {
  it("adds the default token config and removes it again", () => {
    const enabled = setPaginateEnabled(api, true);
    expect(enabled.paginate).toEqual({ type: "token", tokenPath: "nextPageToken", tokenParam: "nextPageToken" });
    expect("paginate" in setPaginateEnabled(enabled, false)).toBe(false);
  });

  it("keeps an existing config when enabled again", () => {
    expect(setPaginateEnabled(withToken, true)).toBe(withToken);
  });
});

describe("setPaginateField", () => {
  it("switching to link drops the token-only keys", () => {
    const link = setPaginateField({ ...withToken, paginate: { ...(withToken.paginate as object), itemsPath: "issues" } }, "type", "link");
    expect(link.paginate).toEqual({ type: "link", itemsPath: "issues" });
  });

  it("switching back to token restores the default token path and parameter", () => {
    const token = setPaginateField({ ...api, paginate: { type: "link" } }, "type", "token");
    expect(token.paginate).toEqual({ type: "token", tokenPath: "nextPageToken", tokenParam: "nextPageToken" });
  });

  it("stores maxPages digits as a number and keeps other text for validation", () => {
    expect((setPaginateField(withToken, "maxPages", " 50 ").paginate as Record<string, unknown>).maxPages).toBe(50);
    expect((setPaginateField(withToken, "maxPages", "1e3").paginate as Record<string, unknown>).maxPages).toBe("1e3");
  });

  it("removes an emptied optional field but keeps an empty required token field", () => {
    const withItems = setPaginateField(withToken, "itemsPath", "issues");
    expect((withItems.paginate as Record<string, unknown>).itemsPath).toBe("issues");
    expect("itemsPath" in (setPaginateField(withItems, "itemsPath", "").paginate as object)).toBe(false);
    expect("maxPages" in (setPaginateField(withToken, "maxPages", " ").paginate as object)).toBe(false);
    expect((setPaginateField(withToken, "tokenPath", "").paginate as Record<string, unknown>).tokenPath).toBe("");
  });

  it("does not change the original step", () => {
    setPaginateField(withToken, "stopPath", "isLast");
    expect("stopPath" in (withToken.paginate as object)).toBe(false);
  });
});
