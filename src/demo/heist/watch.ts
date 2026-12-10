import type { TerminalHandle } from '../../terminal';

/** Default per-character delay for the typed replay. Matches the library's
 *  `run({ typed: true })` default so the whole 25s number stays close to the
 *  copy in the Heist menu label. */
const TYPED_DELAY_MS = 40;
const SHELL_TAB = 'shell';

/** One scripted step. `focus` moves the viewer to a tab, `type` drives a
 *  command through the shell (via the library's `run()`), `wait` holds the
 *  stage. The orchestrator runs them in order; a cancel at any point stops
 *  the sequence without resuming. */
export type WatchStep =
  | { kind: 'focus'; tab: string }
  | { kind: 'type'; command: string; typed?: number }
  | { kind: 'wait'; ms: number };

/** The mission replay. Timing is picked so a visitor watching without
 *  touching anything lands near the "0:25" promise in the menu label.
 *  The exact beats live here rather than in `menus.ts` because the
 *  menu only knows "start the replay" — pacing belongs with the script. */
export const DEFAULT_SCRIPT: ReadonlyArray<WatchStep> = [
  { kind: 'focus', tab: SHELL_TAB },
  { kind: 'wait', ms: 400 },
  { kind: 'type', command: 'ls' },
  { kind: 'wait', ms: 1200 },
  { kind: 'type', command: 'cat mission.txt' },
  { kind: 'wait', ms: 3200 },
  { kind: 'type', command: 'transfer resume.md GH0ST' },
  // GH0ST's story bot drives COMMS from here. Hold long enough that the
  // transfer completes and the resume pay-off appears before we release.
  { kind: 'wait', ms: 14000 },
];

export type WatchHandle = {
  /** Abort the replay. No-op after it has already finished. */
  cancel(): void;
  /** Resolves when the script finishes or is cancelled. Never rejects. */
  done: Promise<void>;
};

type StartOptions = {
  /** Replace the built-in script. Mostly for tests. */
  script?: ReadonlyArray<WatchStep>;
  /** Attach the global cancel listeners inside this window instead of the
   *  real one. Tests pass a document-level stub so a `window.addEventListener`
   *  spy isn't needed. */
  globalTarget?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  /** Override the per-char delay for `type` steps that don't carry their own. */
  typedDelayMs?: number;
};

const abortableDelay = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const onAbort = () => { clearTimeout(timer); resolve(); };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });

/** Kick off a scripted replay of the heist against the terminal handle.
 *  The library's `run()` already cancels its own typing on a keystroke or
 *  click inside a pane; this orchestrator layers a window-level cancel on
 *  top so a click or key outside the pane (or between typed steps, during
 *  a `wait`) also lets the visitor take back control. */
export const startWatch = (
  handle: TerminalHandle,
  options: StartOptions = {},
): WatchHandle => {
  const ac = new AbortController();
  const script = options.script ?? DEFAULT_SCRIPT;
  const typedDefault = options.typedDelayMs ?? TYPED_DELAY_MS;
  const target: Pick<Window, 'addEventListener' | 'removeEventListener'> =
    options.globalTarget ?? (typeof window !== 'undefined' ? window : {
      addEventListener: () => {},
      removeEventListener: () => {},
    });

  const onInput = () => ac.abort();

  // Deferred by one tick so the event that *started* the replay (e.g. an
  // Enter keydown on the menu item, or a pointerdown on a touch target)
  // doesn't bubble back up and immediately cancel us.
  const attachTimer = setTimeout(() => {
    if (ac.signal.aborted) return;
    target.addEventListener('keydown', onInput, { capture: true });
    target.addEventListener('pointerdown', onInput, { capture: true });
  }, 0);

  const cleanup = () => {
    clearTimeout(attachTimer);
    target.removeEventListener('keydown', onInput, { capture: true });
    target.removeEventListener('pointerdown', onInput, { capture: true });
  };

  const done = (async () => {
    try {
      for (const step of script) {
        if (ac.signal.aborted) return;
        if (step.kind === 'focus') {
          handle.focusTab(step.tab);
        } else if (step.kind === 'type') {
          const typed = step.typed ?? typedDefault;
          await handle.run(step.command, { typed, tab: SHELL_TAB });
        } else {
          await abortableDelay(step.ms, ac.signal);
        }
      }
    } finally {
      cleanup();
    }
  })();

  return {
    cancel: () => ac.abort(),
    done,
  };
};
