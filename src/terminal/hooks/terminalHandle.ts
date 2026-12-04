import type { Dispatch, MutableRefObject } from 'react';
import { nanoid } from 'nanoid';
import { layoutReducer, type LayoutAction, type LayoutState } from './layoutReducer';
import type { TerminalHandle, TerminalLayout } from '../types';

type HandleDeps = {
  stateRef: MutableRefObject<LayoutState>;
  snapshotRef: MutableRefObject<TerminalLayout>;
  dispatchRef: MutableRefObject<Dispatch<LayoutAction>>;
  hasTabsRef: MutableRefObject<boolean>;
  registry: MutableRefObject<Map<string, AbortController>>;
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
  };
};
