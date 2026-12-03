import type { LayoutState } from './layoutReducer';
import { visibleIdsOf } from './layoutReducer';
import type { TerminalLayout, TerminalLayoutSplit, TerminalLayoutTab } from '../types';

export type { TerminalLayout, TerminalLayoutSplit, TerminalLayoutTab };

const deepFreeze = <T>(obj: T): T => {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(value);
    }
  }
  return obj;
};

/** Build a public snapshot from internal state. `publishedRatio` overrides
 *  the split's ratio, used to hide intra-drag ratio changes from consumers. */
export const toLayoutSnapshot = (
  state: LayoutState,
  publishedRatio?: number,
): TerminalLayout => {
  const byId = new Map(state.tabList.map(t => [t.id, t]));
  const activeInternal = byId.get(state.activeId);
  const activeTab = activeInternal ? activeInternal.key : state.activeId;

  const visibleIds = new Set(visibleIdsOf(state));

  const split: TerminalLayoutSplit | null = state.split
    ? {
        direction: state.split.direction,
        first: byId.get(state.split.first)!.key,
        second: byId.get(state.split.second)!.key,
        ratio: publishedRatio ?? state.split.ratio,
      }
    : null;

  const tabs: TerminalLayoutTab[] = state.tabList.map(t => ({
    key: t.key,
    label: t.label,
    active: t.id === state.activeId,
    visible: visibleIds.has(t.id),
    unread: !!t.unread,
  }));

  return deepFreeze({ tabs, activeTab, split, narrow: state.narrow });
};
