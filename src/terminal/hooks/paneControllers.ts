import type { RunResult } from '../types';

/** Per-pane controller surface that the public `TerminalHandle` reaches into
 *  when it needs to drive input for a specific tab. Each `TerminalPane`
 *  registers itself on mount (in a `useLayoutEffect`, so `newTab`'s
 *  `flushSync` sees the registration) and unregisters on unmount. */
export type PaneController = {
  /** Type `line` into the pane's input and press Enter. */
  enterLine(
    line: string,
    options: { delay: number; signal: AbortSignal },
  ): Promise<RunResult>;
};

export type PaneControllerRegistry = Map<string, PaneController>;
