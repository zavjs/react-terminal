import { useCallback, useMemo, useReducer } from 'react';
import type { Dispatch, MutableRefObject } from 'react';
import { nanoid } from 'nanoid';
import type { TabConfig, InitialLayout } from '../types';
import type { Tab, Split } from '../split/types';
import { resolveInitialLayout } from '../split/resolveInitialLayout';
import { layoutReducer, visibleIdsOf, type LayoutAction, type LayoutState } from './layoutReducer';

type UseTabsArgs = {
  tabs: boolean | TabConfig[] | undefined;
  initialLayout: InitialLayout | undefined;
  registry: MutableRefObject<Map<string, AbortController>>;
};

export type UseTabsReturn = {
  tabList: Tab[];
  activeId: string;
  split: Split;
  visibleIds: string[];
  slotOf: (id: string) => 'first' | 'second' | null;
  activateTab: (id: string) => void;
  addTab: () => void;
  closeTab: (id: string) => void;
  dispatch: Dispatch<LayoutAction>;
};

// Owns the tab lifecycle via a single reducer. State (tabList, activeId,
// split) transitions through pure actions so sub-hooks (useSplitter,
// useTabDnd) and view-level callbacks all dispatch instead of calling
// scattered setters. Visibility is derived — no mirror refs.
export const useTabs = ({ tabs, initialLayout, registry }: UseTabsArgs): UseTabsReturn => {
  const initial = useMemo<LayoutState>(() => {
    const seededTabs: Tab[] = Array.isArray(tabs) && tabs.length > 0
      ? tabs.map(cfg => ({ id: nanoid(), label: cfg.label, program: cfg.program }))
      : [{ id: nanoid(), label: 'Terminal 1' }];
    const seededConfigs = Array.isArray(tabs) ? tabs : undefined;
    const { activeId, split } = resolveInitialLayout(seededTabs, seededConfigs, initialLayout);
    return { tabList: seededTabs, activeId, split, tabCounter: 2 };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [state, dispatch] = useReducer(layoutReducer, initial);

  const visibleIds = useMemo(
    () => visibleIdsOf(state),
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
    // Program lifecycle is the only side effect — reducer stays pure.
    registry.current.get(id)?.abort();
    registry.current.delete(id);
    dispatch({ type: 'closeTab', id });
  }, [registry]);

  return {
    tabList: state.tabList,
    activeId: state.activeId,
    split: state.split,
    visibleIds,
    slotOf,
    activateTab,
    addTab,
    closeTab,
    dispatch,
  };
};
