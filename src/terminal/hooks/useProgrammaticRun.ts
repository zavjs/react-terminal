import { useCallback, useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { abortableDelay } from '../utils/abortableDelay';
import type { PaneController, PaneControllerRegistry } from './paneControllers';
import type { RunResult } from '../types';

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
  /** Abort any in-flight `enterLine()` call. Safe to call when no run is
   *  active. Any in-progress replay resolves with `{ status: 'aborted' }`. */
  cancelActiveRun: () => void;
};

/** Owns the pane's `enterLine()` entry point: streams characters into the
 *  edit buffer with a per-char delay, submits through shell or program
 *  stdin, and publishes a `PaneController` into the shared registry so the
 *  public `TerminalHandle.run()` can reach this pane by tab id.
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

  // Drive a line through the input path as if the user had typed it, then
  // submit. Each call clears the edit buffer first (equivalent to Ctrl-U)
  // so a half-typed line from the visitor never gets prefixed onto the
  // replay. `delay === 0` submits instantly. A keydown or pointer-down on
  // the pane, or an abort through the signal, stops the loop and leaves
  // whatever has been typed so far on the edit line.
  const enterLine = useCallback(async (
    line: string,
    opts: { delay: number; signal: AbortSignal },
  ): Promise<RunResult> => {
    if (inputLockedRef.current) return { status: 'refused', reason: 'locked' };

    runAbortRef.current?.abort();
    const ac = new AbortController();
    runAbortRef.current = ac;

    // Forward external aborts into the internal controller so the typed
    // loop tears down from either source.
    const external = opts.signal;
    const onExternalAbort = () => ac.abort();
    if (external.aborted) ac.abort();
    else external.addEventListener('abort', onExternalAbort, { once: true });

    const { signal } = ac;
    const { delay } = opts;

    try {
      // Equivalent to pressing Ctrl-U before typing — the replay owns the
      // whole line, not just an extension of what the visitor left there.
      setLine('');
      if (delay > 0) {
        for (let i = 1; i <= line.length; i++) {
          if (signal.aborted) return { status: 'aborted' };
          setLine(line.slice(0, i));
          await abortableDelay(delay, signal);
        }
      }
      if (signal.aborted) return { status: 'aborted' };
      setLine('');
      if (isProgramRunningRef.current) {
        const label = programPromptRef.current ?? promptRef.current;
        submitProgramInputRef.current(line, label);
      } else {
        submitInputRef.current(line, promptRef.current);
      }
      // TODO(8.4): resolve on ready, not just after submit. For now the
      // submit path returns immediately and "ready" is treated as the
      // next tick.
      return { status: 'ready' };
    } finally {
      external.removeEventListener('abort', onExternalAbort);
      if (runAbortRef.current === ac) runAbortRef.current = null;
    }
  }, [setLine]);

  useEffect(() => {
    if (!tabId || !paneControllers) return;
    const controller: PaneController = { enterLine };
    const reg = paneControllers.current;
    reg.set(tabId, controller);
    return () => {
      if (reg.get(tabId) === controller) reg.delete(tabId);
    };
  }, [tabId, paneControllers, enterLine]);

  return { cancelActiveRun };
};
