import type { Split } from './types';

export type DropTarget =
  | 'content:left'
  | 'content:right'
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

export const resolveDropAction = ({ draggedId, target, activeId, split }: Args): DropAction => {
  if (target === 'content:center') {
    if (!split && draggedId === activeId) return { kind: 'noop' };
    return { kind: 'apply', activeId: draggedId, split: null };
  }

  const firstTab = split ? split.first : activeId;
  const secondTab = split ? split.second : null;
  const targetKey = target === 'content:left' ? 'first' : 'second';
  const targetTab = targetKey === 'first' ? firstTab : secondTab;
  const oppositeTab = targetKey === 'first' ? secondTab : firstTab;

  if (draggedId === targetTab) return { kind: 'noop' };

  const prevTarget = targetTab ?? activeId;
  const keptOpposite = oppositeTab ?? activeId;
  const opposite = draggedId === oppositeTab ? prevTarget : keptOpposite;

  const newFirst = targetKey === 'first' ? draggedId : opposite;
  const newSecond = targetKey === 'first' ? opposite : draggedId;
  if (newFirst === newSecond) return { kind: 'noop' };

  return {
    kind: 'apply',
    activeId: draggedId,
    split: {
      first: newFirst,
      second: newSecond,
      direction: split?.direction ?? 'row',
      ratio: split?.ratio ?? 0.5,
    },
  };
};
