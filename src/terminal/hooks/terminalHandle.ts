import type { Dispatch, MutableRefObject } from 'react';
import { flushSync } from 'react-dom';
import { nanoid } from 'nanoid';
import { layoutReducer, type LayoutAction, type LayoutState } from './layoutReducer';
import type { PaneController, PaneControllerRegistry } from './paneControllers';
import { isDev } from '../utils/isDev';
import type { RunResult, TerminalHandle, TerminalLayout } from '../types';

const DEFAULT_TYPED_DELAY_MS = 40;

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
      // Fail any queued `run()` still waiting for this pane to register —
      // the pane will never mount now, so leaving the waiter hanging would
      // deadlock the queue.
      paneControllers.current.rejectWaiters(id);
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
      // Reject multi-line input up front so the caller gets a clear reason
      // instead of a half-typed replay. Fast-fails without touching the queue.
      if (/[\r\n]/.test(line)) {
        return Promise.resolve<RunResult>({ status: 'refused', reason: 'multiline' });
      }

      // Chain this call onto any existing queue for the same key. Resolution
      // of the previous entry is enough — a cancelled run still releases
      // the next one.
      const prev = runQueues.get(key) ?? Promise.resolve();
      const next = prev.then(async (): Promise<RunResult> => {
        // Resolve the target *now*, inside the queue, so a tab that was
        // live at call time but closed while waiting fails with the right
        // reason instead of stale data.
        const match = stateRef.current.tabList.find(t => t.key === key);
        const targetId = match ? match.id : null;
        if (!targetId) return { status: 'refused', reason: 'unknown-tab' };

        // A `newTab()` in the same event-loop task hasn't had its pane's
        // registration effect run yet, so the registry may briefly lack a
        // controller for a live tab. Yield once to hand React a window
        // to commit and fire the pane's effects, then wait a short budget
        // for `set()` to come in; after that, give up with `unknown-tab`
        // instead of hanging.
        let ctrl: PaneController | null | undefined = paneControllers.current.get(targetId);
        if (!ctrl) {
          await new Promise<void>((r) => setTimeout(r, 0));
          ctrl = paneControllers.current.get(targetId);
        }
        if (!ctrl) {
          const waitAc = new AbortController();
          const forwardCallerAbort = () => waitAc.abort();
          options.signal?.addEventListener('abort', forwardCallerAbort, { once: true });
          ctrl = await paneControllers.current.waitFor(targetId, waitAc.signal, 250);
          options.signal?.removeEventListener('abort', forwardCallerAbort);
          if (!ctrl) {
            if (options.signal?.aborted) return { status: 'aborted' };
            return { status: 'refused', reason: 'unknown-tab' };
          }
        }
        // Re-check the tab still exists after any yield; the signal path
        // doesn't cover a `closeTab` that happens between register and
        // the lookup's return.
        const stillLive = stateRef.current.tabList.some(t => t.id === targetId);
        if (!stillLive) return { status: 'refused', reason: 'unknown-tab' };

        if (options.focus !== false && hasTabsRef.current) {
          dispatch({ type: 'activate', id: targetId });
        }

        const delay = options.typed === true
          ? DEFAULT_TYPED_DELAY_MS
          : options.typed && typeof options.typed === 'object'
            ? Math.max(0, options.typed.delay)
            : 0;

        const ac = new AbortController();
        const external = options.signal;
        const forwardAbort = () => ac.abort();
        if (external) {
          if (external.aborted) ac.abort();
          else external.addEventListener('abort', forwardAbort, { once: true });
        }

        try {
          return await ctrl.enterLine(line, { delay, signal: ac.signal });
        } finally {
          if (external) external.removeEventListener('abort', forwardAbort);
        }
      });

      runQueues.set(key, next);
      // Clean up the slot when this entry resolves, but only if a newer
      // entry hasn't already taken it over.
      next.finally(() => {
        if (runQueues.get(key) === next) runQueues.delete(key);
      });

      return next;
    },
  };
};
