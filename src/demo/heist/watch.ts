import type { Bus, TerminalHandle } from '../../terminal';
import type { HeistEvents } from './events';
import type { MissionProgress } from './mission';

/** Default per-character delay for the typed replay. Matches the library's
 *  `run({ typed: true })` default so the whole 25s number stays close to the
 *  copy in the Heist menu label. */
const TYPED_DELAY_MS = 40;
const SHELL_TAB = 'shell';

/** One scripted step. `focus` moves the viewer to a tab; `type` drives a
 *  command through the shell (via the library's `run()`); `wait` holds the
 *  stage; `awaitProgress` yields until the heist's `mission:progress` bus
 *  event reports at least `done` completed goals, so typed commands land in
 *  sync with the narrative COMMS beats rather than on a flat timer. The
 *  orchestrator runs steps in order; a cancel at any point stops the
 *  sequence without resuming. */
export type WatchStep =
  | { kind: 'focus'; tab: string }
  | { kind: 'type'; command: string; typed?: number }
  | { kind: 'wait'; ms: number }
  | { kind: 'awaitProgress'; done: number; timeoutMs?: number };

/** The mission replay. Beats are pinned to `mission:progress` tick points
 *  (0 = intro done, 1 = ls acknowledged, 2 = mission.txt read, 3 = payload
 *  accepted) so the shell commands land after GH0ST's narration catches up
 *  rather than on a guessed timer. Small `wait` buffers between a progress
 *  tick and the next typed command give the final narration line a beat to
 *  land before it's drowned out by typing. */
export const DEFAULT_SCRIPT: ReadonlyArray<WatchStep> = [
  { kind: 'focus', tab: SHELL_TAB },
  { kind: 'awaitProgress', done: 0, timeoutMs: 8000 },
  { kind: 'wait', ms: 400 },
  { kind: 'type', command: 'ls' },
  { kind: 'awaitProgress', done: 1, timeoutMs: 5000 },
  { kind: 'wait', ms: 1800 },
  { kind: 'type', command: 'cat mission.txt' },
  { kind: 'awaitProgress', done: 2, timeoutMs: 5000 },
  { kind: 'wait', ms: 1800 },
  { kind: 'type', command: 'transfer resume.md GH0ST' },
  // Transfer itself takes several seconds; the story bot then dumps the
  // resume, says goodbye, and hands off to ChanServ. 30s covers the slow path.
  { kind: 'awaitProgress', done: 3, timeoutMs: 30000 },
  { kind: 'wait', ms: 3500 },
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
  /** Heist bus. Required to resolve `awaitProgress` steps; without it those
   *  steps resolve immediately (the script falls back to pure timer pacing). */
  bus?: Bus<HeistEvents>;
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
 *  a `wait`) also lets the visitor take back control. When `bus` is
 *  supplied, step pacing follows `mission:progress` rather than guessed
 *  timers, so narration from COMMS always leads the shell. */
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
  const bus = options.bus;

  // Latest mission progress seen on the bus. Kept outside each `awaitProgress`
  // so a step that targets an already-reached level resolves immediately
  // instead of waiting for the next (possibly never) emission.
  let latestProgress: MissionProgress | null = null;
  const offProgress = bus
    ? bus.on('mission:progress', (p) => { if (p) latestProgress = p; })
    : () => {};

  const waitForProgress = (done: number, timeoutMs: number): Promise<void> =>
    new Promise((resolve) => {
      if (!bus) return resolve();
      if (ac.signal.aborted) return resolve();
      if (latestProgress && latestProgress.done >= done) return resolve();
      let settled = false;
      const settle = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        off();
        ac.signal.removeEventListener('abort', onAbort);
        resolve();
      };
      const timer = setTimeout(settle, timeoutMs);
      const off = bus.on('mission:progress', (p) => {
        if (p && p.done >= done) settle();
      });
      const onAbort = () => settle();
      ac.signal.addEventListener('abort', onAbort, { once: true });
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
    offProgress();
  };

  const done = (async () => {
    try {
      for (const step of script) {
        if (ac.signal.aborted) return;
        if (step.kind === 'focus') {
          handle.focusTab(step.tab);
        } else if (step.kind === 'type') {
          const typed = step.typed ?? typedDefault;
          await handle.run(SHELL_TAB, step.command, { typed: { delay: typed } });
        } else if (step.kind === 'awaitProgress') {
          await waitForProgress(step.done, step.timeoutMs ?? 10000);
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
