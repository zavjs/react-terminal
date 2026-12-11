import { useCallback, useLayoutEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { abortableDelay } from '../utils/abortableDelay';
import type { PaneController, PaneControllerRegistry } from './paneControllers';
import type { RunResult } from '../types';

type Args = {
  tabId?: string;
  paneControllers?: MutableRefObject<PaneControllerRegistry>;
  setLine: (text: string) => void;
  waitForNextReady: (signal: AbortSignal) => Promise<boolean>;
  submitInput: (value: string, prompt: string) => void;
  submitProgramInput: (value: string, prompt: string) => void;
  prompt: string;
  programPrompt: string | null;
  /** Synchronous ref — the render-time boolean lags state commits by a
   *  tick and can lie to the routing check when a promise continuation
   *  wakes between launch and the next render. */
  isProgramRunningRef: MutableRefObject<boolean>;
  /** Synchronous mirror of `inputLocked`, same reason as above. */
  inputLockedRef: MutableRefObject<boolean>;
};

type UseProgrammaticRunReturn = {
  /** Abort any in-flight `enterLine()` call. */
  cancelActiveRun: () => void;
};

export const useProgrammaticRun = (args: Args): UseProgrammaticRunReturn => {
  const { tabId, paneControllers, setLine } = args;
  // One mutable mirror of the hook's args — the `enterLine` useCallback
  // stays stable while still reading every live value.
  const live = useRef(args);
  live.current = args;

  const runAbortRef = useRef<AbortController | null>(null);

  const cancelActiveRun = useCallback(() => {
    const ac = runAbortRef.current;
    if (!ac) return;
    runAbortRef.current = null;
    ac.abort();
  }, []);

  const enterLine = useCallback(async (
    line: string,
    opts: { delay: number; signal: AbortSignal },
  ): Promise<RunResult> => {
    if (live.current.inputLockedRef.current) return { status: 'refused', reason: 'locked' };

    runAbortRef.current?.abort();
    const own = new AbortController();
    runAbortRef.current = own;
    // One signal that trips on either source — this hook's own abort or the
    // caller's. `AbortSignal.any` returns a signal that aborts with the
    // first of its inputs; no manual listener bookkeeping to clean up.
    const signal = AbortSignal.any([own.signal, opts.signal]);

    try {
      // Equivalent to Ctrl-U before typing — the replay owns the whole line.
      setLine('');
      for (let i = 1; i <= line.length && opts.delay > 0; i++) {
        if (signal.aborted) return { status: 'aborted' };
        setLine(line.slice(0, i));
        await abortableDelay(opts.delay, signal);
      }
      if (signal.aborted) return { status: 'aborted' };
      // Re-check: the pane may have locked mid-type (first-program exit
      // during replay), and writing to the shared filesystem would be wrong.
      // Clear the line too so a locked pane doesn't end up showing orphan
      // characters that `refused` claims were never typed.
      if (live.current.inputLockedRef.current) {
        setLine('');
        return { status: 'refused', reason: 'locked' };
      }
      setLine('');

      // Blank shell line: mirrors a visitor's Enter on an empty prompt.
      // Read from the ref, not the render-time boolean — a program that
      // just launched (prompt or exit) may not have re-rendered yet.
      const isProgramRunning = live.current.isProgramRunningRef.current;
      if (!isProgramRunning && line.trim() === '') return { status: 'ready' };

      // Register the ready waiter *before* submit so a synchronous resolve
      // inside the submit path still notifies us.
      const ready = live.current.waitForNextReady(signal);
      try {
        if (isProgramRunning) {
          const label = live.current.programPrompt ?? live.current.prompt;
          live.current.submitProgramInput(line, label);
        } else {
          live.current.submitInput(line, live.current.prompt);
        }
      } catch (err) {
        // The line was submitted; `run()` never rejects. Host bugs must stay
        // visible, so forward through `reportError` (or `console.error`).
        if (typeof reportError === 'function') reportError(err);
        else console.error(err);
        // Abort our own signal so the ready waiter unregisters — otherwise
        // a thrown submit leaves a dangling waiter in the ready set that
        // only a later real readiness event would clear.
        own.abort();
        return { status: 'ready' };
      }
      return (await ready) ? { status: 'ready' } : { status: 'aborted' };
    } finally {
      if (runAbortRef.current === own) runAbortRef.current = null;
    }
  }, [setLine]);

  // Layout effect so newTab()'s flushSync sees the controller.
  useLayoutEffect(() => {
    if (!tabId || !paneControllers) return;
    const controller: PaneController = { enterLine };
    const reg = paneControllers.current;
    reg.set(tabId, controller);
    return () => {
      if (reg.get(tabId) === controller) reg.delete(tabId);
      runAbortRef.current?.abort();
      runAbortRef.current = null;
    };
  }, [tabId, paneControllers, enterLine]);

  return { cancelActiveRun };
};
