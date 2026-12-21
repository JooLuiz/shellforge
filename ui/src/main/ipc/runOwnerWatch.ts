type OwnerListener = (...args: unknown[]) => void;

/** The parts of Electron's WebContents used here (an EventEmitter in tests). */
export interface RunOwner {
  on(eventName: string, listener: OwnerListener): unknown;
  removeListener(eventName: string, listener: OwnerListener): unknown;
  isDestroyed(): boolean;
}

interface NavigationDetails {
  isMainFrame?: unknown;
  isSameDocument?: unknown;
}

/**
 * Electron 31 passes the details on the event object; older versions pass them as
 * positional arguments (event, url, isInPlace, isMainFrame). A reload or a navigation to
 * another page starts a new main-frame document: the page that started the run is gone.
 */
export function isNewMainFrameDocument(args: unknown[]): boolean {
  const details = (typeof args[0] === "object" && args[0] !== null ? args[0] : {}) as NavigationDetails;
  const isMainFrame = typeof details.isMainFrame === "boolean" ? details.isMainFrame : args[3];
  const isSameDocument = typeof details.isSameDocument === "boolean" ? details.isSameDocument : args[2];
  return isMainFrame === true && isSameDocument !== true;
}

/**
 * Calls onGone when the page that started a run can no longer show or stop it:
 * the window is closed, its page crashes, or it reloads / navigates away.
 * Returns a function that removes the listeners.
 */
export function watchRunOwner(owner: RunOwner, onGone: () => void): () => void {
  const handleNavigation = (...args: unknown[]): void => {
    if (isNewMainFrameDocument(args)) {
      onGone();
    }
  };
  const handleGone = (): void => {
    onGone();
  };

  owner.on("did-start-navigation", handleNavigation);
  owner.on("render-process-gone", handleGone);
  owner.on("destroyed", handleGone);

  return () => {
    if (owner.isDestroyed()) {
      return;
    }
    owner.removeListener("did-start-navigation", handleNavigation);
    owner.removeListener("render-process-gone", handleGone);
    owner.removeListener("destroyed", handleGone);
  };
}
