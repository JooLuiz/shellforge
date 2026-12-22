import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { isNewMainFrameDocument, watchRunOwner } from "./runOwnerWatch";

class MockOwner extends EventEmitter {
  destroyed = false;

  isDestroyed(): boolean {
    return this.destroyed;
  }
}

describe("isNewMainFrameDocument", () => {
  it("reads the details from Electron's event object", () => {
    expect(isNewMainFrameDocument([{ isMainFrame: true, isSameDocument: false }])).toBe(true);
    expect(isNewMainFrameDocument([{ isMainFrame: true, isSameDocument: true }])).toBe(false);
    expect(isNewMainFrameDocument([{ isMainFrame: false, isSameDocument: false }])).toBe(false);
  });

  it("falls back to the positional arguments", () => {
    expect(isNewMainFrameDocument([{}, "app://x", false, true])).toBe(true);
    expect(isNewMainFrameDocument([{}, "app://x", true, true])).toBe(false);
    expect(isNewMainFrameDocument([null, "app://x", false, false])).toBe(false);
    expect(isNewMainFrameDocument([])).toBe(false);
  });
});

describe("watchRunOwner", () => {
  it("reports a reload or navigation of the main frame, a crash and a destroyed window", () => {
    const owner = new MockOwner();
    const onGone = vi.fn();
    watchRunOwner(owner, onGone);

    owner.emit("did-start-navigation", { isMainFrame: true, isSameDocument: true });
    owner.emit("did-start-navigation", { isMainFrame: false, isSameDocument: false });
    expect(onGone).not.toHaveBeenCalled();

    owner.emit("did-start-navigation", { isMainFrame: true, isSameDocument: false });
    owner.emit("render-process-gone", {}, { reason: "crashed" });
    owner.emit("destroyed");
    expect(onGone).toHaveBeenCalledTimes(3);
  });

  it("removes its listeners, unless the window is already destroyed", () => {
    const owner = new MockOwner();
    const onGone = vi.fn();
    const stopWatching = watchRunOwner(owner, onGone);

    stopWatching();
    owner.emit("destroyed");
    owner.emit("render-process-gone");
    owner.emit("did-start-navigation", { isMainFrame: true, isSameDocument: false });
    expect(onGone).not.toHaveBeenCalled();
    expect(owner.listenerCount("did-start-navigation")).toBe(0);

    const destroyedOwner = new MockOwner();
    const removeSpy = vi.spyOn(destroyedOwner, "removeListener");
    const stopWatchingDestroyed = watchRunOwner(destroyedOwner, onGone);
    destroyedOwner.destroyed = true;
    stopWatchingDestroyed();
    expect(removeSpy).not.toHaveBeenCalled();
  });
});
