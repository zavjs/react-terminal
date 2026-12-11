import { useCallback, useMemo, useReducer } from 'react';
import type { Dispatch, MutableRefObject } from 'react';
import { nanoid } from 'nanoid';
import type { TabConfig, InitialLayout } from '../types';
import type { Tab, Split } from '../split/types';
import { resolveInitialLayout } from '../split/resolveInitialLayout';
import { seedTabKeys } from './tabKeys';
import { isDev } from '../utils/isDev';
import {
  layoutReducer,
  visibleIdsOf,
  effectiveSplitOf,
  type LayoutAction,
  type LayoutState,
} from './layoutReducer';

type UseTabsArgs = {
  tabs: boolean | TabConfig[] | undefined;
  initialLayout: InitialLayout | undefined;
  registry: MutableRefObject<Map<string, AbortController>>;
};

export type UseTabsReturn = {
  /** Raw reducer state. Consumers that need to derive the public snapshot
   *  read from here so the narrow-aware `split` below can't hide the stored
   *  split. */
  state: LayoutState;
  tabList: Tab[];
  activeId: string;
  /** Narrow-aware split: `null` when the wrapper is narrow. */
  split: Split;
  narrow: boolean;
  visibleIds: string[];
  slotOf: (id: string) => 'first' | 'second' | null;
  activateTab: (id: string) => void;
  addTab: () => void;
  closeTab: (id: string) => void;
  dispatch: Dispatch<LayoutAction>;
};

export const useTabs = ({ tabs, initialLayout, registry }: UseTabsArgs): UseTabsReturn => {
  const initial = useMemo<LayoutState>(() => {
    const inputs = Array.isArray(tabs) && tabs.length > 0
      ? tabs.map(cfg => ({ id: nanoid(), cfg, label: cfg.label }))
      : [{ id: nanoid(), label: 'Terminal 1' }];
    const seeded = seedTabKeys(inputs);
    if (isDev && seeded.duplicates.length > 0) {
      const dupes = Array.from(new Set(seeded.duplicates)).join(', ');
      console.warn(`[react-terminal] Duplicate tab keys in TabConfig: ${dupes}. Kept the first, generated keys for the rest.`);
    }
    const seededConfigs = Array.isArray(tabs) ? tabs : undefined;
    const { activeId, split } = resolveInitialLayout(seeded.tabs, seededConfigs, initialLayout);
    return {
      tabList: seeded.tabs,
      activeId,
      split,
      tabCounter: 2,
      keyCounter: seeded.keyCounter,
      issuedKeys: new Set(seeded.tabs.map(t => t.key)),
      narrow: false,
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [state, dispatch] = useReducer(layoutReducer, initial);

  const visibleIds = useMemo(
    () => visibleIdsOf(state),
    [state],
  );
  const effectiveSplit = useMemo<Split>(
    () => effectiveSplitOf(state),
    [state],
  );

  const slotOf = useCallback((id: string): 'first' | 'second' | null => {
    if (visibleIds[0] === id) return 'first';
    if (visibleIds[1] === id) return 'second';
    return null;
  }, [visibleIds]);

  const activateTab = useCallback((id: string) => dispatch({ type: 'activate', id }), []);

  const addTab = useCallback(() => dispatch({ type: 'addTab', id: nanoid() }), []);

  const closeTab = useCallback((id: string) => {
    registry.current.get(id)?.abort();
    registry.current.delete(id);
    dispatch({ type: 'closeTab', id });
  }, [registry]);

  return {
    state,
    tabList: state.tabList,
    activeId: state.activeId,
    split: effectiveSplit,
    narrow: state.narrow,
    visibleIds,
    slotOf,
    activateTab,
    addTab,
    closeTab,
    dispatch,
  };
};
