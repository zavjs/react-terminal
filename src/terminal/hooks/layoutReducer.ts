import type { Tab, Split } from '../split/types';
import { SPLIT_RATIO_MIN, SPLIT_RATIO_MAX } from '../split/constants';
import type { DropAction } from '../split/dropAction';

export type LayoutState = {
  tabList: Tab[];
  activeId: string;
  split: Split;
  tabCounter: number;
};

export type LayoutAction =
  | { type: 'activate'; id: string }
  | { type: 'addTab'; id: string }
  | { type: 'closeTab'; id: string }
  | { type: 'rename'; id: string; label: string }
  | { type: 'markUnread'; id: string }
  | { type: 'setRatio'; ratio: number }
  | { type: 'applyDropAction'; action: DropAction };

// Which tab ids are currently rendered in the content grid. Pure derivation
// from state; UI reads this to decide unread/visibility.
export const visibleIdsOf = (state: Pick<LayoutState, 'activeId' | 'split'>): string[] => {
  if (!state.split) return [state.activeId];
  return state.split.side === 'before'
    ? [state.split.other, state.activeId]
    : [state.activeId, state.split.other];
};

// Set unread=false on every visible tab. Returns the previous array
// reference when nothing changed so React skips re-renders downstream.
const clearUnreadFor = (tabList: Tab[], ids: string[]): Tab[] => {
  let changed = false;
  const next = tabList.map(t => {
    if (!ids.includes(t.id) || !t.unread) return t;
    changed = true;
    return { ...t, unread: false };
  });
  return changed ? next : tabList;
};

const clamp = (value: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, value));

// Pure reducer: one state (tabList + activeId + split + tabCounter), one
// transition function. Mirror refs are no longer needed — anything that
// reads "current state" dispatches an action instead of reading from a
// stale closure.
export const layoutReducer = (state: LayoutState, action: LayoutAction): LayoutState => {
  switch (action.type) {
    case 'activate': {
      const target = action.id;
      const prevActive = state.activeId;

      let nextActive = state.activeId;
      let nextSplit = state.split;

      if (prevActive !== target) {
        nextActive = target;
        if (state.split && target === state.split.other) {
          // Clicking the other visible pane keeps the layout; `side` flips
          // so the two panes stay in the exact same screen slots. If only
          // `other` were updated, the `side`-derived order would swap the
          // panes visually.
          nextSplit = {
            ...state.split,
            other: prevActive,
            side: state.split.side === 'after' ? 'before' : 'after',
          };
        }
      }

      const nextVisible = visibleIdsOf({ activeId: nextActive, split: nextSplit });
      const nextTabList = clearUnreadFor(state.tabList, nextVisible);

      if (
        nextActive === state.activeId &&
        nextSplit === state.split &&
        nextTabList === state.tabList
      ) {
        return state;
      }

      return { ...state, activeId: nextActive, split: nextSplit, tabList: nextTabList };
    }

    case 'addTab': {
      const label = `Terminal ${state.tabCounter}`;
      const newTab: Tab = { id: action.id, label };
      return {
        ...state,
        tabList: [...state.tabList, newTab],
        activeId: action.id,
        tabCounter: state.tabCounter + 1,
      };
    }

    case 'closeTab': {
      if (state.tabList.length === 1) return state;
      const idx = state.tabList.findIndex(t => t.id === action.id);
      if (idx === -1) return state;
      const next = state.tabList.filter(t => t.id !== action.id);

      const isActive = state.activeId === action.id;
      const isSplitOther = state.split?.other === action.id;

      if (isActive) {
        if (state.split) {
          const other = state.split.other;
          const replacement = next.find(t => t.id !== other);
          if (replacement) {
            return {
              ...state,
              tabList: clearUnreadFor(next, [replacement.id, other]),
              activeId: replacement.id,
            };
          }
          return {
            ...state,
            tabList: clearUnreadFor(next, [other]),
            activeId: other,
            split: null,
          };
        }
        const fallback = next[Math.min(idx, next.length - 1)].id;
        return {
          ...state,
          tabList: clearUnreadFor(next, [fallback]),
          activeId: fallback,
        };
      }

      if (isSplitOther) {
        return { ...state, tabList: next, split: null };
      }

      return { ...state, tabList: next };
    }

    case 'rename': {
      let changed = false;
      const nextTabList = state.tabList.map(t => {
        if (t.id !== action.id || t.label === action.label) return t;
        changed = true;
        return { ...t, label: action.label };
      });
      return changed ? { ...state, tabList: nextTabList } : state;
    }

    case 'markUnread': {
      // Hidden tabs only — a visible pane receiving output must not sprout
      // an unread dot (spec §6.2).
      if (visibleIdsOf(state).includes(action.id)) return state;
      let changed = false;
      const nextTabList = state.tabList.map(t => {
        if (t.id !== action.id || t.unread) return t;
        changed = true;
        return { ...t, unread: true };
      });
      return changed ? { ...state, tabList: nextTabList } : state;
    }

    case 'setRatio': {
      if (!state.split) return state;
      const clamped = clamp(action.ratio, SPLIT_RATIO_MIN, SPLIT_RATIO_MAX);
      if (state.split.ratio === clamped) return state;
      return { ...state, split: { ...state.split, ratio: clamped } };
    }

    case 'applyDropAction': {
      const a = action.action;
      if (a.kind === 'noop') return state;
      const nextVisible = visibleIdsOf({ activeId: a.activeId, split: a.split });
      return {
        ...state,
        activeId: a.activeId,
        split: a.split,
        tabList: clearUnreadFor(state.tabList, nextVisible),
      };
    }
  }
};
