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

export type PaneControllerRegistry = Map<string, PaneController>;
