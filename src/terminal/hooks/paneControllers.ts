/** Per-pane controller surface that the public `TerminalHandle` reaches into
 *  when it needs to drive input for a specific tab. Each `TerminalPane`
 *  registers itself on mount and unregisters on unmount, keyed by tab id.
 *
 *  The registry is held in a ref on the owning `<Terminal>` so panes can
 *  publish without re-rendering their parent, and the handle factory can
 *  resolve the current pane without closing over stale React state. */
export type PaneController = {
  /** Drive a programmatic command through this pane's input path. `typed` is
   *  a per-character delay in ms; `0` submits instantly. Resolves when the
   *  run completes or is cancelled. */
  run(command: string, options: { typed: number }): Promise<void>;
};

export type PaneControllerRegistry = Map<string, PaneController>;
