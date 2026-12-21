import { ModalCloseButton } from "../../../components/ModalCloseButton";
import { useModalDismiss } from "../../../hooks/useModalDismiss";
import type { RunActionFeedbackKind, UseRunActionModalResult } from "../hooks/useRunActionModal";
import { RunOutputPanel } from "./RunOutputPanel";

type RunActionModalProps = Omit<UseRunActionModalResult, "openRunModal" | "runActionName"> & {
  runActionName: string;
};

const FEEDBACK_CLASS_BY_KIND: Record<RunActionFeedbackKind, string> = {
  success: "success-banner",
  failed: "error-banner",
  error: "error-banner",
  stopped: "info-banner run-output-stopped",
};

export function RunActionModal({
  closeRunModal,
  hasRunStarted,
  isRunningAction,
  isStopping,
  outputLines,
  runAction,
  runActionFeedback,
  runActionName,
  runArgsDraft,
  setRunArgsDraft,
  setVerbose,
  stopAction,
  stopErrorMessage,
  trimmedLineCount,
  verbose,
}: RunActionModalProps): JSX.Element {
  // While an action runs, Escape and a click outside do nothing: closing stops the action,
  // so that needs the ✕ button (or Stop).
  const { backdropProps, panelProps } = useModalDismiss(closeRunModal, {
    enabled: !isRunningAction,
  });

  return (
    <div className="modal-backdrop" {...backdropProps}>
      <div className="modal" style={{ width: "min(960px, 95vw)" }} {...panelProps}>
        <header className="modal-header">
          <h3>Executing action {runActionName}</h3>
          <ModalCloseButton onClick={closeRunModal} />
        </header>
        <div className="modal-body">
          {Object.keys(runArgsDraft).length > 0 ? (
            Object.keys(runArgsDraft).map((argName) => (
              <label key={argName} className="field-block">
                {`{{${argName}}}`}
                <input
                  value={runArgsDraft[argName]}
                  disabled={isRunningAction}
                  onChange={(event) =>
                    setRunArgsDraft((previousRunArgsDraft) => ({
                      ...previousRunArgsDraft,
                      [argName]: event.target.value,
                    }))
                  }
                />
              </label>
            ))
          ) : (
            <p className="status-text">This action does not require arguments.</p>
          )}

          <label className="run-output-verbose">
            <input
              type="checkbox"
              checked={verbose}
              disabled={isRunningAction}
              onChange={(event) => setVerbose(event.target.checked)}
            />
            Verbose (show every step&apos;s results)
          </label>

          {hasRunStarted ? (
            <RunOutputPanel
              isRunning={isRunningAction}
              lines={outputLines}
              trimmedLineCount={trimmedLineCount}
            />
          ) : null}

          {stopErrorMessage ? <div className="warning-box">{stopErrorMessage}</div> : null}

          {runActionFeedback ? (
            <div className={FEEDBACK_CLASS_BY_KIND[runActionFeedback.kind]}>
              {runActionFeedback.message}
            </div>
          ) : null}

          <div className="modal-actions">
            {isRunningAction ? (
              <button
                type="button"
                className="button button-red"
                onClick={() => void stopAction()}
                disabled={isStopping}
              >
                {isStopping ? "Stopping..." : "Stop"}
              </button>
            ) : (
              <button type="button" className="button button-red" onClick={closeRunModal}>
                Cancel
              </button>
            )}
            <button
              type="button"
              className="button button-green"
              onClick={() => void runAction()}
              disabled={isRunningAction}
            >
              {isRunningAction ? "Running..." : "Run Now"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
