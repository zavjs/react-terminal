import { useState, useRef, useCallback } from 'react';
import type { MutableRefObject } from 'react';
import { nanoid } from 'nanoid';
import type { TabConfig, InitialLayout } from '../types';
import type { Tab, Split } from '../split/types';
import { resolveInitialLayout } from '../split/resolveInitialLayout';

type UseTabsArgs = {
  tabs: boolean | TabConfig[] | undefined;
  initialLayout: InitialLayout | undefined;
  registry: MutableRefObject<Map<string, AbortController>>;
};

// Owns the tab lifecycle: seeding, active-id, split layout, activate /
// add / close transitions, and unread clearing. Terminal.tsx composes
// this with the DOM/view concerns (splitter, cssVars, settings, panes).
export const useTabs = ({ tabs, initialLayout, registry }: UseTabsArgs) => {
  const initialState = useRef<{ tabList: Tab[]; activeId: string; split: Split }>();
  if (!initialState.current) {
    const seededTabs: Tab[] = Array.isArray(tabs) && tabs.length > 0
      ? tabs.map(cfg => ({ id: nanoid(), label: cfg.label, program: cfg.program }))
      : [{ id: nanoid(), label: 'Terminal 1' }];
    const seededConfigs = Array.isArray(tabs) ? tabs : undefined;
    const { activeId: initialActive, split: initialSplit } = resolveInitialLayout(
      seededTabs,
      seededConfigs,
      initialLayout,
    );
    initialState.current = { tabList: seededTabs, activeId: initialActive, split: initialSplit };
  }

  const [tabList, setTabList] = useState<Tab[]>(initialState.current.tabList);
  const [activeId, setActiveId] = useState<string>(initialState.current.activeId);
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const [split, setSplit] = useState<Split>(initialState.current.split);
  const tabCounter = useRef(2);

  const visibleIds: string[] = split
    ? (split.side === 'before' ? [split.other, activeId] : [activeId, split.other])
    : [activeId];
  const visibleIdsRef = useRef(visibleIds);
  visibleIdsRef.current = visibleIds;

  const slotOf = (id: string): 'first' | 'second' | null => {
    if (visibleIds[0] === id) return 'first';
    if (visibleIds[1] === id) return 'second';
    return null;
  };

  // Activation rules (split spec §4):
  //   - No split:              simply set `activeId`.
  //   - Target == split.other: move focus to the other visible pane.
  //     Previous active takes the other slot AND `side` flips, so the two
  //     visible panes keep the exact same screen positions — only the
  //     focus outline moves.
  //   - Target is hidden:      replace the focused side. The split stays;
  //     previous active becomes hidden.
  // Unread clears for every id that is now visible, not just the target.
  const activateTab = useCallback((id: string) => {
    const prevActive = activeIdRef.current;
    if (prevActive !== id) {
      setActiveId(id);
      setSplit(prev => {
        if (!prev) return prev;
        if (id === prev.other) {
          return {
            ...prev,
            other: prevActive,
            side: prev.side === 'after' ? 'before' : 'after',
          };
        }
        return prev;
      });
    }
    setTabList(prev => prev.map(t => (
      t.id === id || (split && t.id === split.other) ? { ...t, unread: false } : t
    )));
  }, [split]);

  const addTab = () => {
    const id = nanoid();
    setTabList(prev => [...prev, { id, label: `Terminal ${tabCounter.current++}` }]);
    activateTab(id);
  };

  const closeTab = (id: string) => {
    if (tabList.length === 1) return;
    const idx = tabList.findIndex(t => t.id === id);
    const next = tabList.filter(t => t.id !== id);
    setTabList(next);

    const isSplitOther = split?.other === id;
    const isActive = activeId === id;

    if (isActive) {
      if (split) {
        // Focused side closed while in a split: keep the split alive by
        // promoting the first non-`other` remaining tab into the focused
        // slot. Only collapse when `other` is the only tab left.
        const other = split.other;
        const replacement = next.find(t => t.id !== other);
        if (replacement) {
          setActiveId(replacement.id);
          setTabList(prev => prev.map(t => t.id === replacement.id ? { ...t, unread: false } : t));
        } else {
          setSplit(null);
          activateTab(other);
        }
      } else {
        activateTab(next[Math.min(idx, next.length - 1)].id);
      }
    } else if (isSplitOther) {
      // The `other` slot was visible but unfocused: collapse the split and
      // keep focus on the active pane.
      setSplit(null);
    }
    // Closing a tab that is not visible leaves the layout alone.

    registry.current.get(id)?.abort();
    registry.current.delete(id);
  };

  return {
    tabList, setTabList,
    activeId, setActiveId,
    split, setSplit,
    visibleIds, visibleIdsRef, slotOf,
    activateTab, addTab, closeTab,
  };
};
