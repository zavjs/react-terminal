import type { Tab, Split } from '../split/types';
import { SPLIT_RATIO_MIN, SPLIT_RATIO_MAX } from '../split/constants';
import type { DropAction } from '../split/dropAction';
import type { Program } from '../types';
import { nextGeneratedKey } from './tabKeys';
export type LayoutState = {
  tabList: Tab[];
  activeId: string;
  split: Split;
  tabCounter: number;
  /** Monotonic counter feeding generated tab keys. Seeded past the highest
   *  `tab-<n>` the host passed in, then bumped by 1 on every addTab, so a
   *  generated key never repeats, even after the live tab is closed. */
  keyCounter: number;
  /** Every key ever handed out in this session — live, closed, or
   *  host-supplied. Explicit keys in `addTab` are only honored when they
   *  are not already here, so a `run()` call that targets a key can never
   *  hit a resurrected tab that happens to share a name with a dead one. */
  issuedKeys: Set<string>;
  narrow: boolean;
};

export type LayoutAction =
  | { type: 'activate'; id: string }
  | { type: 'addTab'; id: string; label?: string; program?: Program; key?: string }
  | { type: 'closeTab'; id: string }
  | { type: 'rename'; id: string; label: string }
  | { type: 'markUnread'; id: string }
  | { type: 'setRatio'; ratio: number }
  | { type: 'setNarrow'; narrow: boolean }
  | { type: 'applyDropAction'; action: DropAction }
  | { type: 'split'; direction: 'row' | 'column'; with?: string }
  | { type: 'swap' }
  | { type: 'unsplit' };

export const visibleIdsOf = (
  state: Pick<LayoutState, 'activeId' | 'split' | 'narrow'>,
): string[] => {
  if (state.narrow || !state.split) return [state.activeId];
  return [state.split.first, state.split.second];
};

export const effectiveSplitOf = (state: Pick<LayoutState, 'split' | 'narrow'>): Split =>
  state.narrow ? null : state.split;

const replaceSlot = (
  split: NonNullable<Split>,
  from: string,
  to: string,
): NonNullable<Split> => ({
  ...split,
  first: split.first === from ? to : split.first,
  second: split.second === from ? to : split.second,
});

const otherSlot = (split: NonNullable<Split>, id: string): string =>
  split.first === id ? split.second : split.first;

const isVisibleSlot = (split: Split, id: string): boolean =>
  !!split && (split.first === id || split.second === id);

const nextTabIdAfter = (list: Tab[], id: string): string | null => {
  if (list.length < 2) return null;
  const idx = list.findIndex(t => t.id === id);
  if (idx < 0) return null;
  return list[(idx + 1) % list.length].id;
};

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

export const layoutReducer = (state: LayoutState, action: LayoutAction): LayoutState => {
  switch (action.type) {
    case 'activate': {
      const target = action.id;
      const prevActive = state.activeId;

      const nextSplit = state.split && !isVisibleSlot(state.split, target)
        ? replaceSlot(state.split, prevActive, target)
        : state.split;

      const nextVisible = visibleIdsOf({
        activeId: target,
        split: nextSplit,
        narrow: state.narrow,
      });
      const nextTabList = clearUnreadFor(state.tabList, nextVisible);

      if (
        target === prevActive &&
        nextSplit === state.split &&
        nextTabList === state.tabList
      ) {
        return state;
      }
      return { ...state, activeId: target, split: nextSplit, tabList: nextTabList };
    }

    case 'addTab': {
      const label = action.label ?? `Terminal ${state.tabCounter}`;
      // Explicit key only wins when it has never been issued in this
      // session. Otherwise fall back to the generated counter.
      // `nextGeneratedKey` skips past any explicit key (live or closed)
      // that would collide, so `newTab({ key: 'tab-5' })` can never be
      // echoed by a later auto-generated `tab-5`.
      const explicit = action.key;
      const useExplicit = explicit !== undefined && !state.issuedKeys.has(explicit);
      let key: string;
      let nextCounter: number;
      if (useExplicit) {
        key = explicit as string;
        nextCounter = state.keyCounter;
      } else {
        const generated = nextGeneratedKey(state.issuedKeys, state.keyCounter);
        key = generated.key;
        nextCounter = generated.nextCounter;
      }
      // When a split is open, a plain focus change would leave the new tab
      // hidden. Replace the slot that currently holds activeId so the new tab
      // actually renders, the same rule `activate` uses for hidden targets.
      const nextSplit = state.split && !state.narrow
        ? replaceSlot(state.split, state.activeId, action.id)
        : state.split;
      const nextIssued = new Set(state.issuedKeys);
      nextIssued.add(key);
      return {
        ...state,
        tabList: [
          ...state.tabList,
          { id: action.id, key, label, program: action.program },
        ],
        activeId: action.id,
        split: nextSplit,
        tabCounter: state.tabCounter + 1,
        keyCounter: nextCounter,
        issuedKeys: nextIssued,
      };
    }

    case 'closeTab': {
      if (state.tabList.length === 1) return state;
      const idx = state.tabList.findIndex(t => t.id === action.id);
      if (idx === -1) return state;
      const next = state.tabList.filter(t => t.id !== action.id);

      const isActive = state.activeId === action.id;
      const splitHasId = !!state.split && isVisibleSlot(state.split, action.id);

      if (isActive) {
        if (state.split) {
          const other = otherSlot(state.split, action.id);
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

      if (splitHasId) {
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

    case 'setNarrow': {
      if (state.narrow === action.narrow) return state;
      if (!action.narrow && state.split) {
        const nextVisible = visibleIdsOf({
          activeId: state.activeId,
          split: state.split,
          narrow: false,
        });
        const nextTabList = clearUnreadFor(state.tabList, nextVisible);
        return { ...state, narrow: false, tabList: nextTabList };
      }
      return { ...state, narrow: action.narrow };
    }

    case 'split': {
      const activeId = state.activeId;
      const explicit = action.with;
      const otherId = explicit !== undefined
        ? (explicit !== activeId && state.tabList.some(t => t.id === explicit) ? explicit : null)
        : nextTabIdAfter(state.tabList, activeId);
      if (!otherId) return state;
      const direction = action.direction;
      const ratio = state.split && state.split.direction === direction ? state.split.ratio : 0.5;
      const newSplit: NonNullable<Split> = { first: activeId, second: otherId, direction, ratio };
      if (
        state.split &&
        state.split.first === newSplit.first &&
        state.split.second === newSplit.second &&
        state.split.direction === newSplit.direction &&
        state.split.ratio === newSplit.ratio
      ) {
        return state;
      }
      const nextVisible = visibleIdsOf({ activeId, split: newSplit, narrow: state.narrow });
      return { ...state, split: newSplit, tabList: clearUnreadFor(state.tabList, nextVisible) };
    }

    case 'swap': {
      if (!state.split) return state;
      return {
        ...state,
        split: { ...state.split, first: state.split.second, second: state.split.first },
      };
    }

    case 'unsplit': {
      if (!state.split) return state;
      return { ...state, split: null };
    }

    case 'applyDropAction': {
      const a = action.action;
      if (a.kind === 'noop') return state;
      // Reject drops that carry ids outside this terminal's tabList: a tab
      // dragged from another terminal on the same page, or a tab closed
      // mid-drag, would otherwise end up in `split` and crash the next
      // snapshot when byId lookups return undefined.
      const known = new Set(state.tabList.map(t => t.id));
      if (!known.has(a.activeId)) return state;
      if (a.split && (!known.has(a.split.first) || !known.has(a.split.second))) return state;
      const nextVisible = visibleIdsOf({
        activeId: a.activeId,
        split: a.split,
        narrow: state.narrow,
      });
      return {
        ...state,
        activeId: a.activeId,
        split: a.split,
        tabList: clearUnreadFor(state.tabList, nextVisible),
      };
    }
  }
};
