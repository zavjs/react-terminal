import type { RunResult } from '../types';

/** Per-pane controller surface that the public `TerminalHandle` reaches into
 *  when it needs to drive input for a specific tab. Each `TerminalPane`
 *  registers itself on mount and unregisters on unmount, keyed by tab id.
 *
 *  The registry is held in a ref on the owning `<Terminal>` so panes can
 *  publish without re-rendering their parent, and the handle factory can
 *  resolve the current pane without closing over stale React state. */
export type PaneController = {
  /** Type `line` into the pane's input and press Enter. `delay` is the
   *  per-character delay in ms (0 for instant). `signal`, when aborted,
   *  stops the typing without pressing Enter and leaves the already-typed
   *  characters on the edit line.
   *
   *  Resolves `ready` when the next line can be entered (shell prompt back,
   *  launched program at `ctx.prompt()`, program exit, line handed to a
   *  running prompt, or queued as typeahead). Resolves `refused` with a
   *  reason when nothing was typed (locked pane, multiline input). Resolves
   *  `aborted` when the signal fired or the pane was torn down. */
  enterLine(
    line: string,
    options: { delay: number; signal: AbortSignal },
  ): Promise<RunResult>;
};

/** Thin event-aware map of tabId → PaneController. The handle calls
 *  `waitFor()` instead of polling the raw map so a `run()` issued after
 *  `newTab()` — in the same event-loop task — picks up the controller as
 *  soon as the pane's registration effect fires, without racing against
 *  React's effect scheduling. */
export type PaneControllerRegistry = {
  get(tabId: string): PaneController | undefined;
  set(tabId: string, controller: PaneController): void;
  /** Idempotent: only deletes when the stored controller is the one passed
   *  in, so an older unregister from a stale closure can't clobber a
   *  freshly-registered controller. */
  delete(tabId: string, expected?: PaneController): void;
  /** Resolves with the controller as soon as it is registered under
   *  `tabId`, or with `null` after the signal aborts, the tab is
   *  explicitly rejected via `rejectWaiters`, or `timeoutMs` elapses. */
  waitFor(tabId: string, signal: AbortSignal, timeoutMs?: number): Promise<PaneController | null>;
  /** Fail all pending `waitFor` promises for `tabId` with `null`. Called
   *  by `closeTab` so a `run()` queued against a tab that closes before
   *  its pane ever registers refuses with `unknown-tab` instead of
   *  hanging forever. */
  rejectWaiters(tabId: string): void;
};

export const createPaneControllerRegistry = (): PaneControllerRegistry => {
  const controllers = new Map<string, PaneController>();
  const waiters = new Map<string, Set<(ctrl: PaneController | null) => void>>();

  const resolveWaiters = (tabId: string, ctrl: PaneController | null) => {
    const set = waiters.get(tabId);
    if (!set) return;
    waiters.delete(tabId);
    set.forEach((resolve) => resolve(ctrl));
  };

  return {
    get: (tabId) => controllers.get(tabId),
    set: (tabId, controller) => {
      controllers.set(tabId, controller);
      resolveWaiters(tabId, controller);
    },
    delete: (tabId, expected) => {
      const current = controllers.get(tabId);
      if (expected && current !== expected) return;
      controllers.delete(tabId);
    },
    waitFor: (tabId, signal, timeoutMs) => new Promise((resolve) => {
      const live = controllers.get(tabId);
      if (live) return resolve(live);
      if (signal.aborted) return resolve(null);
      let timer: ReturnType<typeof setTimeout> | null = null;
      const cleanup = () => {
        if (timer) { clearTimeout(timer); timer = null; }
        signal.removeEventListener('abort', onAbort);
        const set = waiters.get(tabId);
        set?.delete(fn);
        if (set && set.size === 0) waiters.delete(tabId);
      };
      const onAbort = () => { cleanup(); resolve(null); };
      const fn = (ctrl: PaneController | null) => { cleanup(); resolve(ctrl); };
      let set = waiters.get(tabId);
      if (!set) { set = new Set(); waiters.set(tabId, set); }
      set.add(fn);
      signal.addEventListener('abort', onAbort, { once: true });
      if (timeoutMs !== undefined) {
        timer = setTimeout(() => { cleanup(); resolve(null); }, timeoutMs);
      }
    }),
    rejectWaiters: (tabId) => resolveWaiters(tabId, null),
  };
};
