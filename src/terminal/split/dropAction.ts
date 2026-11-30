import type { Split } from './types';

export type DropTarget =
  | 'content:left'
  | 'content:right'
  | 'content:top'
  | 'content:bottom'
  | 'content:center';

export type DropAction =
  | { kind: 'noop' }
  | { kind: 'apply'; activeId: string; split: Split };

type Args = {
  draggedId: string;
  target: DropTarget;
  activeId: string;
  split: Split;
};

type Edge = { slot: 'first' | 'second'; direction: 'row' | 'column' };

const EDGES: Record<Exclude<DropTarget, 'content:center'>, Edge> = {
  'content:left':   { slot: 'first',  direction: 'row' },
  'content:right':  { slot: 'second', direction: 'row' },
  'content:top':    { slot: 'first',  direction: 'column' },
  'content:bottom': { slot: 'second', direction: 'column' },
};

export const resolveDropAction = ({ draggedId, target, activeId, split }: Args): DropAction => {
  if (target === 'content:center') {
    if (!split && draggedId === activeId) return { kind: 'noop' };
    return { kind: 'apply', activeId: draggedId, split: null };
  }

  const { slot: slotKey, direction: targetDirection } = EDGES[target];
  const firstTab = split ? split.first : activeId;
  const secondTab = split ? split.second : null;
  const targetTab = slotKey === 'first' ? firstTab : secondTab;
  const oppositeTab = slotKey === 'first' ? secondTab : firstTab;

  // Same-slot no-op only when orientation also matches. Dropping on
  // "bottom" while a side-by-side split has the tab in the "second"
  // (right) slot should still flip the split to vertical.
  if (
    draggedId === targetTab &&
    (!split || split.direction === targetDirection)
  ) {
    return { kind: 'noop' };
  }

  const prevTarget = targetTab ?? activeId;
  const keptOpposite = oppositeTab ?? activeId;
  const opposite = draggedId === oppositeTab ? prevTarget : keptOpposite;

  const newFirst = slotKey === 'first' ? draggedId : opposite;
  const newSecond = slotKey === 'first' ? opposite : draggedId;
  if (newFirst === newSecond) return { kind: 'noop' };

  // Keep the current ratio when the orientation stays the same, reset
  // otherwise — a horizontal 30/70 split rarely maps to a sensible
  // vertical ratio.
  const ratio = split && split.direction === targetDirection ? split.ratio : 0.5;

  return {
    kind: 'apply',
    activeId: draggedId,
    split: { first: newFirst, second: newSecond, direction: targetDirection, ratio },
  };
};
