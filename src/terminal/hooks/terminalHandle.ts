import type { Dispatch, MutableRefObject } from 'react';
import { flushSync } from 'react-dom';
import { nanoid } from 'nanoid';
import { layoutReducer, type LayoutAction, type LayoutState } from './layoutReducer';
import type { PaneControllerRegistry } from './paneControllers';
import { isDev } from '../utils/isDev';
import type { RunResult, TerminalHandle, TerminalLayout } from '../types';

const DEFAULT_TYPED_DELAY_MS = 40;

const toDelay = (typed: boolean | { delay: number } | undefined): number => {
  if (typed === true) return DEFAULT_TYPED_DELAY_MS;
  if (typed && typeof typed === 'object') return Math.max(0, typed.delay);
  return 0;
};

type HandleDeps = {
  stateRef: MutableRefObject<LayoutState>;
  snapshotRef: MutableRefObject<TerminalLayout>;
  dispatchRef: MutableRefObject<Dispatch<LayoutAction>>;
  hasTabsRef: MutableRefObject<boolean>;
  registry: MutableRefObject<Map<string, AbortController>>;
  paneControllers: MutableRefObject<PaneControllerRegistry>;
};

/** Build the public imperative handle. Pure factory — no React. Each method
 *  computes "did state change?" by running the reducer directly against the
 *  latest state ref, then dispatching only when the result differs. Chained
 *  commands see the fresh state because the ref is advanced synchronously. */
export const createTerminalHandle = ({
  stateRef,
  snapshotRef,
  dispatchRef,
  hasTabsRef,
  registry,
  paneControllers,
}: HandleDeps): TerminalHandle => {
  const idForKey = (key: string): string | null => {
    const t = stateRef.current.tabList.find(x => x.key === key);
    return t ? t.id : null;
  };

  const dispatch = (action: LayoutAction): boolean => {
    const current = stateRef.current;
    const next = layoutReducer(current, action);
    if (next === current) return false;
    stateRef.current = next;
    dispatchRef.current(action);
    return true;
  };

  // One queue per public tab key. Successive `run()` calls on the same key
  // are chained so the second only begins once the first resolves, mirroring
  // how a visitor can only press Enter once at a time. A cancelled first
  // run still lets the second begin — the chain waits on resolution, not
  // on success.
  const runQueues = new Map<string, Promise<unknown>>();

  return {
    getLayout: () => snapshotRef.current,

    focusTab: (key) => {
      if (!hasTabsRef.current) return false;
      const id = idForKey(key);
      return id ? dispatch({ type: 'activate', id }) : false;
    },

    newTab: (options) => {
      if (!hasTabsRef.current) return '';
      const id = nanoid();
      const current = stateRef.current;
      const requested = options?.key;
      // In development, warn the host when their explicit key clashes with
      // one that was already issued (live or closed). Production stays quiet
      // — the reducer still generates a fresh key so the call succeeds.
      if (
        requested !== undefined &&
        current.issuedKeys.has(requested) &&
        isDev
      ) {
        console.warn(
          `[react-terminal] newTab: key "${requested}" was already issued in this session; generating a fresh key instead. Keys are never reused.`,
        );
      }
      const action: LayoutAction = {
        type: 'addTab',
        id,
        label: options?.label,
        program: options?.program,
        key: requested,
      };
      const next = layoutReducer(current, action);
      if (next === current) return '';
      // Read the key the reducer actually assigned — it may skip past
      // explicit `tab-<n>` entries to avoid collisions.
      const key = next.tabList[next.tabList.length - 1].key;
      stateRef.current = next;
      // `flushSync` forces React to commit synchronously, so the new
      // pane's `useLayoutEffect` registers its controller before `newTab`
      // returns. That lets a `run()` issued immediately after `newTab()`
      // in the same event-loop task find the controller without waiting.
      flushSync(() => dispatchRef.current(action));
      return key;
    },

    closeTab: (key) => {
      if (!hasTabsRef.current) return false;
      const id = idForKey(key);
      if (!id) return false;
      const current = stateRef.current;
      const action: LayoutAction = { type: 'closeTab', id };
      const next = layoutReducer(current, action);
      if (next === current) return false;
      registry.current.get(id)?.abort();
      registry.current.delete(id);
      stateRef.current = next;
      dispatchRef.current(action);
      return true;
    },

    split: (direction, options) => {
      if (!hasTabsRef.current) return false;
      let withId: string | undefined;
      if (options?.with !== undefined) {
        const resolved = idForKey(options.with);
        if (!resolved) return false;
        withId = resolved;
      }
      return dispatch({ type: 'split', direction, with: withId });
    },

    swap: () => hasTabsRef.current && dispatch({ type: 'swap' }),
    unsplit: () => hasTabsRef.current && dispatch({ type: 'unsplit' }),
    setRatio: (ratio) => hasTabsRef.current && dispatch({ type: 'setRatio', ratio }),

    run: (key, line, options = {}) => {
      if (/[\r\n]/.test(line)) {
        return Promise.resolve<RunResult>({ status: 'refused', reason: 'multiline' });
      }
      // Already-cancelled runs never join the queue — they'd just block
      // behind a predecessor they were never going to wait on anyway.
      if (options.signal?.aborted) {
        return Promise.resolve<RunResult>({ status: 'aborted' });
      }

      // Chain on the queue for this key so successive runs on the same tab
      // land in order. Resolution (not success) releases the next entry —
      // a cancelled run still lets the queued one start.
      const prev = runQueues.get(key) ?? Promise.resolve();
      let cancelledWhileQueued = false;
      const onQueueAbort = () => { cancelledWhileQueued = true; };
      options.signal?.addEventListener('abort', onQueueAbort, { once: true });

      const work = prev.then(async (): Promise<RunResult> => {
        options.signal?.removeEventListener('abort', onQueueAbort);
        if (cancelledWhileQueued) return { status: 'aborted' };

        // Resolve late, inside the queue, so a tab that closed while
        // queued fails with the right reason instead of stale data.
        const match = stateRef.current.tabList.find(t => t.key === key);
        const targetId = match ? match.id : null;
        if (!targetId) return { status: 'refused', reason: 'unknown-tab' };
        const ctrl = paneControllers.current.get(targetId);
        if (!ctrl) return { status: 'refused', reason: 'unknown-tab' };

        if (options.focus !== false && hasTabsRef.current) {
          dispatch({ type: 'activate', id: targetId });
        }
        if (!stateRef.current.tabList.some(t => t.id === targetId)) {
          return { status: 'refused', reason: 'unknown-tab' };
        }

        // Pass the caller's signal straight through; the pane combines it
        // with its own abort via `AbortSignal.any`.
        const signal = options.signal ?? new AbortController().signal;
        return ctrl.enterLine(line, { delay: toDelay(options.typed), signal });
      });

      runQueues.set(key, work);
      work.finally(() => {
        if (runQueues.get(key) === work) runQueues.delete(key);
      });

      // The queue stays blocked by the predecessor (even if it never
      // resolves), but the caller sees `aborted` as soon as its signal
      // fires — it isn't held hostage by someone else's run.
      return new Promise<RunResult>((resolve) => {
        const onCallerAbort = () => resolve({ status: 'aborted' });
        if (options.signal) {
          options.signal.addEventListener('abort', onCallerAbort, { once: true });
        }
        work.then((r) => {
          options.signal?.removeEventListener('abort', onCallerAbort);
          resolve(r);
        });
      });
    },
  };
};
