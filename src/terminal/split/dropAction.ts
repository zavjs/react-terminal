import type { Split } from './types';

export type DropTarget =
  | 'content:left'
  | 'content:right'
  | 'content:center';

// All layout outcomes collapse to a single `apply` action carrying the
// resulting (activeId, split) pair. `noop` means nothing changes.
export type DropAction =
  | { kind: 'noop' }
  | { kind: 'apply'; activeId: string; split: Split };

type Args = {
  draggedId: string;
  target: DropTarget;
  activeId: string;
  split: Split;
};

// [before-slot, after-slot]. Before = left (row) / top (column).
const visiblePair = (
  activeId: string,
  split: Split,
): [string, string | null] => {
  if (!split) return [activeId, null];
  return split.side === 'before'
    ? [split.other, activeId]
    : [activeId, split.other];
};

// Decide the drop action by looking at **slot occupancy**, not focus.
// "In view" (visible) and "active" (focused among visible) are distinct
// concepts — a drop onto the slot the dragged tab already occupies is a
// no-op regardless of which side has focus.
export const resolveDropAction = ({ draggedId, target, activeId, split }: Args): DropAction => {
  if (target === 'content:center') {
    // Center drop = make the dragged tab the sole visible pane.
    //   - If already the sole pane (no split, dragged is active) → noop.
    //   - Otherwise, focus dragged and clear the split.
    if (!split && draggedId === activeId) return { kind: 'noop' };
    return { kind: 'apply', activeId: draggedId, split: null };
  }

  const [beforeTab, afterTab] = visiblePair(activeId, split);
  const targetSlotTab = target === 'content:left' ? beforeTab : afterTab;
  const oppositeSlotTab = target === 'content:left' ? afterTab : beforeTab;

  // Dragged already sits in the target slot — nothing changes.
  if (draggedId === targetSlotTab) return { kind: 'noop' };

  // Swap case: dragged was in the opposite slot, so the previous target
  // tab takes the opposite slot. Otherwise the opposite slot keeps its
  // current occupant (or the active tab, for a from-single split).
  const otherAfterDrop =
    draggedId === oppositeSlotTab ? targetSlotTab : oppositeSlotTab;
  const resolvedOther = otherAfterDrop ?? activeId;

  if (draggedId === resolvedOther) return { kind: 'noop' };

  // `side` describes where `other` sits relative to the (new) active
  // tab. Target = left slot → other is on the right → side 'after'.
  const newSide = target === 'content:left' ? 'after' : 'before';
  const direction = split?.direction ?? 'row';
  const ratio = split?.ratio ?? 0.5;

  return {
    kind: 'apply',
    activeId: draggedId,
    split: { other: resolvedOther, side: newSide, direction, ratio },
  };
};
