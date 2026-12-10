import { useCallback, useLayoutEffect, useRef } from 'react';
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
  /** Returns a promise that resolves the next time the pane is ready for
   *  another line: command finished with no program launched, program
   *  reached `ctx.prompt()`, program exited, or input handed off to a
   *  running program. Registered *before* submit so the signal isn't lost. */
  waitForNextReady: () => Promise<void>;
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
  waitForNextReady,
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
  const waitForNextReadyRef = useRef(waitForNextReady);
  waitForNextReadyRef.current = waitForNextReady;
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
      // Re-check the lock after the typed loop: the pane may have been
      // locked mid-type (first-program exit during replay), at which
      // point writing to the shared filesystem via submit is wrong.
      if (inputLockedRef.current) return { status: 'refused', reason: 'locked' };
      setLine('');
      // Program stdin accepts blank lines as valid input; the shell
      // mirrors a visitor's Enter on an empty prompt, which is a no-op.
      // Returning ready ourselves also avoids a stray ready-waiter that
      // would otherwise persist until the next real submission.
      if (!isProgramRunningRef.current && line.trim() === '') {
        return { status: 'ready' };
      }
      // Register the ready waiter *before* submit so a synchronous
      // resolve-ready inside the submit path (completed shell command,
      // or a program that calls `ctx.prompt()` on the same tick) still
      // notifies us.
      const ready = waitForNextReadyRef.current();
      try {
        if (isProgramRunningRef.current) {
          const label = programPromptRef.current ?? promptRef.current;
          submitProgramInputRef.current(line, label);
        } else {
          submitInputRef.current(line, promptRef.current);
        }
      } catch (err) {
        // The line was submitted and side effects (echo, history, tree)
        // already landed; `run()` is documented to never reject. But host
        // bugs in `onCommand` or a downstream listener must stay visible —
        // surface the error through `reportError` (or `console.error`) and
        // still resolve `ready`.
        if (typeof reportError === 'function') reportError(err);
        else console.error(err);
        return { status: 'ready' };
      }
      // Race ready vs abort. Abort takes precedence — but at this point
      // the line has already been submitted, so an "abort" after Enter
      // doesn't un-submit. It only short-circuits waiting for ready.
      const abortedBeforeReady = await new Promise<boolean>((resolve) => {
        const onAbort = () => { signal.removeEventListener('abort', onAbort); resolve(true); };
        if (signal.aborted) return resolve(true);
        signal.addEventListener('abort', onAbort, { once: true });
        ready.then(() => {
          signal.removeEventListener('abort', onAbort);
          resolve(false);
        });
      });
      return abortedBeforeReady ? { status: 'aborted' } : { status: 'ready' };
    } finally {
      external.removeEventListener('abort', onExternalAbort);
      if (runAbortRef.current === ac) runAbortRef.current = null;
    }
  }, [setLine]);

  // Layout effect, not effect: it fires synchronously during React's
  // commit phase. Paired with the handle's `flushSync` inside `newTab`,
  // this makes a `run()` call in the same event-loop task find the
  // freshly-mounted pane's controller — no polling, no race.
  useLayoutEffect(() => {
    if (!tabId || !paneControllers) return;
    const controller: PaneController = { enterLine };
    const reg = paneControllers.current;
    reg.set(tabId, controller);
    return () => {
      // Guard against clobbering a freshly-registered controller from a
      // stale closure.
      if (reg.get(tabId) === controller) reg.delete(tabId);
      // Tab close or Terminal unmount while a run is in flight: resolve
      // the still-pending enterLine as aborted by tripping its signal.
      runAbortRef.current?.abort();
      runAbortRef.current = null;
    };
  }, [tabId, paneControllers, enterLine]);

  return { cancelActiveRun };
};
