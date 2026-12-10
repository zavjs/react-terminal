import { useCallback, useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { abortableDelay } from '../utils/abortableDelay';
import type { PaneController, PaneControllerRegistry } from './paneControllers';

type Args = {
  tabId?: string;
  paneControllers?: MutableRefObject<PaneControllerRegistry>;
  /** Write a string into the edit buffer. The pane renders it and keeps the
   *  caret at the end — this hook never touches the DOM directly. */
  setLine: (text: string) => void;
  submitInput: (value: string, prompt: string) => void;
  submitProgramInput: (value: string, prompt: string) => void;
  prompt: string;
  programPrompt: string | null;
  isProgramRunning: boolean;
  inputLocked: boolean;
};

type UseProgrammaticRunReturn = {
  /** Abort any in-flight `run()` replay. Safe to call when no run is active. */
  cancelActiveRun: () => void;
};

/** Owns the pane's `run()` entry point: streams characters into the input
 *  with a per-char delay, submits through shell or program stdin, and
 *  publishes a `PaneController` into the shared registry so the public
 *  `TerminalHandle.run()` can reach this pane by tab id.
 *
 *  Live arguments are mirrored into refs so the controller stays stable
 *  across renders — the handle factory captures the registry map once at
 *  mount and relies on controllers being stable identities. */
export const useProgrammaticRun = ({
  tabId,
  paneControllers,
  setLine,
  submitInput,
  submitProgramInput,
  prompt,
  programPrompt,
  isProgramRunning,
  inputLocked,
}: Args): UseProgrammaticRunReturn => {
  const runAbortRef = useRef<AbortController | null>(null);

  const submitInputRef = useRef(submitInput);
  submitInputRef.current = submitInput;
  const submitProgramInputRef = useRef(submitProgramInput);
  submitProgramInputRef.current = submitProgramInput;
  const promptRef = useRef(prompt);
  promptRef.current = prompt;
  const programPromptRef = useRef(programPrompt);
  programPromptRef.current = programPrompt;
  const isProgramRunningRef = useRef(isProgramRunning);
  isProgramRunningRef.current = isProgramRunning;
  const inputLockedRef = useRef(inputLocked);
  inputLockedRef.current = inputLocked;

  const cancelActiveRun = useCallback(() => {
    const ac = runAbortRef.current;
    if (!ac) return;
    runAbortRef.current = null;
    ac.abort();
  }, []);

  // Drive a command through the input path as if the user had typed it.
  // `typed === 0` submits instantly; otherwise each character appears after
  // `typed` ms. A keydown or pointer-down on the pane aborts mid-type and
  // leaves whatever has been typed so far in the input so the visitor can
  // keep editing.
  const runProgrammatic = useCallback(async (command: string, opts: { typed: number }) => {
    if (inputLockedRef.current) return;
    runAbortRef.current?.abort();
    const ac = new AbortController();
    runAbortRef.current = ac;
    const { signal } = ac;
    const { typed } = opts;
    try {
      if (typed > 0) {
        for (let i = 1; i <= command.length; i++) {
          if (signal.aborted) return;
          setLine(command.slice(0, i));
          await abortableDelay(typed, signal);
        }
      }
      if (signal.aborted) return;
      setLine('');
      if (isProgramRunningRef.current) {
        const label = programPromptRef.current ?? promptRef.current;
        submitProgramInputRef.current(command, label);
      } else {
        submitInputRef.current(command, promptRef.current);
      }
    } finally {
      if (runAbortRef.current === ac) runAbortRef.current = null;
    }
  }, [setLine]);

  useEffect(() => {
    if (!tabId || !paneControllers) return;
    const controller: PaneController = { run: runProgrammatic };
    const reg = paneControllers.current;
    reg.set(tabId, controller);
    return () => {
      if (reg.get(tabId) === controller) reg.delete(tabId);
    };
  }, [tabId, paneControllers, runProgrammatic]);

  return { cancelActiveRun };
};
