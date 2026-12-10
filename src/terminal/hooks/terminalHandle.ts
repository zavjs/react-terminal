import type { Dispatch, MutableRefObject } from 'react';
import { nanoid } from 'nanoid';
import { layoutReducer, type LayoutAction, type LayoutState } from './layoutReducer';
import type { PaneControllerRegistry } from './paneControllers';
import type { TerminalHandle, TerminalLayout } from '../types';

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

  const run = (action: LayoutAction): boolean => {
    const current = stateRef.current;
    const next = layoutReducer(current, action);
    if (next === current) return false;
    stateRef.current = next;
    dispatchRef.current(action);
    return true;
  };

  return {
    getLayout: () => snapshotRef.current,

    focusTab: (key) => {
      if (!hasTabsRef.current) return false;
      const id = idForKey(key);
      return id ? run({ type: 'activate', id }) : false;
    },

    newTab: (options) => {
      if (!hasTabsRef.current) return '';
      const id = nanoid();
      const current = stateRef.current;
      const action: LayoutAction = {
        type: 'addTab',
        id,
        label: options?.label,
        program: options?.program,
      };
      const next = layoutReducer(current, action);
      if (next === current) return '';
      // Read the key the reducer actually assigned — it may skip past
      // explicit `tab-<n>` entries to avoid collisions.
      const key = next.tabList[next.tabList.length - 1].key;
      stateRef.current = next;
      dispatchRef.current(action);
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
      return run({ type: 'split', direction, with: withId });
    },

    swap: () => hasTabsRef.current && run({ type: 'swap' }),
    unsplit: () => hasTabsRef.current && run({ type: 'unsplit' }),
    setRatio: (ratio) => hasTabsRef.current && run({ type: 'setRatio', ratio }),

    run: async (key, line, options = {}) => {
      // Reject multi-line input up front so the caller gets a clear reason
      // instead of a half-typed replay. `\r\n` and `\n` both count.
      if (/[\r\n]/.test(line)) {
        return { status: 'refused', reason: 'multiline' };
      }

      // The reducer always carries at least one tab id — even under
      // `tabs={false}` — so looking up by key works uniformly.
      const match = stateRef.current.tabList.find(t => t.key === key);
      const targetId = match ? match.id : null;
      if (!targetId) {
        return { status: 'refused', reason: 'unknown-tab' };
      }
      const ctrl = paneControllers.current.get(targetId);
      if (!ctrl) {
        return { status: 'refused', reason: 'unknown-tab' };
      }

      // Bring the target forward (visible, focused) unless the caller
      // explicitly opts out. On narrow layouts only one pane is shown, so
      // this is what makes the replay visible there at all.
      if (options.focus !== false && hasTabsRef.current) {
        run({ type: 'activate', id: targetId });
      }

      const delay = options.typed === true
        ? DEFAULT_TYPED_DELAY_MS
        : options.typed && typeof options.typed === 'object'
          ? Math.max(0, options.typed.delay)
          : 0;

      // Externally supplied AbortSignal: forward aborts into the controller's
      // own signal so the pane can tear down its typed loop.
      const ac = new AbortController();
      const external = options.signal;
      if (external) {
        if (external.aborted) ac.abort();
        else external.addEventListener('abort', () => ac.abort(), { once: true });
      }

      return ctrl.enterLine(line, { delay, signal: ac.signal });
    },
  };
};
