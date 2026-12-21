import { useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { ActionConfig } from "../../../../shared/types";
import { collectRequiredArgs } from "../utils/actionConfigUtils";
import {
  feedbackFromError,
  feedbackFromResult,
  type RunActionFeedback,
} from "../utils/runFeedback";
import type { RunOutputLine } from "../utils/runOutputBuffer";
import { useRunOutput } from "./useRunOutput";

export type { RunActionFeedback, RunActionFeedbackKind } from "../utils/runFeedback";

export const STOP_FAILED_MESSAGE = "Couldn't stop the action. Try again.";

interface OpenRunModalInput {
  actionName: string;
  actionConfig?: ActionConfig;
}

export interface UseRunActionModalResult {
  hasRunStarted: boolean;
  isRunningAction: boolean;
  isStopping: boolean;
  /** Set when Stop could not end the action, so the user can try again. */
  stopErrorMessage: string | null;
  outputLines: RunOutputLine[];
  trimmedLineCount: number;
  runActionFeedback: RunActionFeedback | null;
  runActionName: string | null;
  runArgsDraft: Record<string, string>;
  verbose: boolean;
  closeRunModal: () => void;
  openRunModal: (input: OpenRunModalInput) => void;
  runAction: () => Promise<void>;
  stopAction: () => Promise<void>;
  setRunArgsDraft: Dispatch<SetStateAction<Record<string, string>>>;
  setVerbose: Dispatch<SetStateAction<boolean>>;
}

export function useRunActionModal(): UseRunActionModalResult {
  const output = useRunOutput();
  const [isRunningAction, setIsRunningAction] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [hasRunStarted, setHasRunStarted] = useState(false);
  const [runActionName, setRunActionName] = useState<string | null>(null);
  const [runArgsDraft, setRunArgsDraft] = useState<Record<string, string>>({});
  const [verbose, setVerbose] = useState(false);
  const [runActionFeedback, setRunActionFeedback] = useState<RunActionFeedback | null>(null);
  const [stopErrorMessage, setStopErrorMessage] = useState<string | null>(null);
  // The run still in progress (null once it ends); closing the modal stops it.
  const activeRunIdRef = useRef<string | null>(null);

  const resetRunState = (): void => {
    output.reset();
    setHasRunStarted(false);
    setIsRunningAction(false);
    setIsStopping(false);
    setStopErrorMessage(null);
    setRunActionFeedback(null);
  };

  const openRunModal = ({ actionName, actionConfig }: OpenRunModalInput): void => {
    const requiredArgs = actionConfig ? collectRequiredArgs(actionConfig) : [];
    const initialArgs = requiredArgs.reduce(
      (accumulator, argName) => ({ ...accumulator, [argName]: "" }),
      {} as Record<string, string>,
    );
    resetRunState();
    setRunActionName(actionName);
    setRunArgsDraft(initialArgs);
    setVerbose(false);
  };

  const closeRunModal = (): void => {
    const activeRunId = activeRunIdRef.current;
    activeRunIdRef.current = null;
    if (activeRunId) {
      void window.api.customActions.stop(activeRunId).catch(() => undefined);
    }
    resetRunState();
    setRunActionName(null);
    setRunArgsDraft({});
    setVerbose(false);
  };

  const runAction = async (): Promise<void> => {
    if (!runActionName || activeRunIdRef.current) {
      return;
    }
    const runId = crypto.randomUUID();
    activeRunIdRef.current = runId;
    output.start(runId);
    setHasRunStarted(true);
    setIsRunningAction(true);
    setIsStopping(false);
    setRunActionFeedback(null);

    let feedback: RunActionFeedback;
    try {
      const result = await window.api.customActions.run({
        runId,
        actionName: runActionName,
        args: runArgsDraft,
        verbose,
      });
      feedback = feedbackFromResult(result);
    } catch (error) {
      feedback = feedbackFromError(error);
    }

    // The modal was closed or another run started: this result is no longer shown.
    if (activeRunIdRef.current !== runId) {
      return;
    }
    activeRunIdRef.current = null;
    output.finish();
    setRunActionFeedback(feedback);
    setIsRunningAction(false);
    setIsStopping(false);
    setStopErrorMessage(null);
  };

  const stopAction = async (): Promise<void> => {
    const runId = activeRunIdRef.current;
    if (!runId) {
      return;
    }
    setIsStopping(true);
    setStopErrorMessage(null);
    let isStopped = false;
    try {
      isStopped = await window.api.customActions.stop(runId);
    } catch {
      isStopped = false;
    }
    // False also comes back when the run has just ended; its result then clears the message.
    if (!isStopped && activeRunIdRef.current === runId) {
      setIsStopping(false);
      setStopErrorMessage(STOP_FAILED_MESSAGE);
    }
  };

  return {
    hasRunStarted,
    isRunningAction,
    isStopping,
    stopErrorMessage,
    outputLines: output.lines,
    trimmedLineCount: output.trimmedLineCount,
    runActionFeedback,
    runActionName,
    runArgsDraft,
    verbose,
    closeRunModal,
    openRunModal,
    runAction,
    stopAction,
    setRunArgsDraft,
    setVerbose,
  };
}
