import { describe, it, expect } from 'vitest';
import { resolveDropAction } from './dropAction';
import type { Split } from './types';

const noSplit: Split = null;
// active=A on left (before), B on right (after).
const splitABafter: Split = { other: 'B', side: 'after', direction: 'row', ratio: 0.5 };
// active=A on right (after), B on left (before).
const splitABbefore: Split = { other: 'B', side: 'before', direction: 'row', ratio: 0.5 };

describe('resolveDropAction: center drops (promote to sole pane)', () => {
  it('no-op when dragging the already-sole pane onto center', () => {
    expect(resolveDropAction({ draggedId: 'A', target: 'content:center', activeId: 'A', split: noSplit }))
      .toEqual({ kind: 'noop' });
  });

  it('collapses the split onto the dragged active tab', () => {
    expect(resolveDropAction({ draggedId: 'A', target: 'content:center', activeId: 'A', split: splitABafter }))
      .toEqual({ kind: 'apply', activeId: 'A', split: null });
  });

  it('collapses the split onto the dragged unfocused visible tab', () => {
    expect(resolveDropAction({ draggedId: 'B', target: 'content:center', activeId: 'A', split: splitABafter }))
      .toEqual({ kind: 'apply', activeId: 'B', split: null });
  });

  it('swaps to the dragged hidden tab and collapses to it', () => {
    expect(resolveDropAction({ draggedId: 'C', target: 'content:center', activeId: 'A', split: splitABafter }))
      .toEqual({ kind: 'apply', activeId: 'C', split: null });
  });

  it('activates a hidden tab (no prior split) and keeps single view', () => {
    expect(resolveDropAction({ draggedId: 'B', target: 'content:center', activeId: 'A', split: noSplit }))
      .toEqual({ kind: 'apply', activeId: 'B', split: null });
  });
});

describe('resolveDropAction: no-ops based on slot occupancy', () => {
  it('dragging the active tab onto its own slot is a no-op (no split)', () => {
    expect(resolveDropAction({ draggedId: 'A', target: 'content:left', activeId: 'A', split: noSplit }))
      .toEqual({ kind: 'noop' });
    expect(resolveDropAction({ draggedId: 'A', target: 'content:right', activeId: 'A', split: noSplit }))
      .toEqual({ kind: 'noop' });
  });

  it('dragging the active tab (left slot) onto left is a no-op', () => {
    expect(resolveDropAction({ draggedId: 'A', target: 'content:left', activeId: 'A', split: splitABafter }))
      .toEqual({ kind: 'noop' });
  });

  it('dragging the unfocused visible tab onto its own slot is a no-op', () => {
    expect(resolveDropAction({ draggedId: 'B', target: 'content:right', activeId: 'A', split: splitABafter }))
      .toEqual({ kind: 'noop' });
    expect(resolveDropAction({ draggedId: 'B', target: 'content:left', activeId: 'A', split: splitABbefore }))
      .toEqual({ kind: 'noop' });
  });
});

describe('resolveDropAction: splits and swaps', () => {
  it('no split → dragging hidden onto right opens a split with active on left', () => {
    expect(resolveDropAction({ draggedId: 'B', target: 'content:right', activeId: 'A', split: noSplit }))
      .toEqual({
        kind: 'apply',
        activeId: 'B',
        split: { other: 'A', side: 'before', direction: 'row', ratio: 0.5 },
      });
  });

  it('no split → dragging hidden onto left opens a split with active on right', () => {
    expect(resolveDropAction({ draggedId: 'B', target: 'content:left', activeId: 'A', split: noSplit }))
      .toEqual({
        kind: 'apply',
        activeId: 'B',
        split: { other: 'A', side: 'after', direction: 'row', ratio: 0.5 },
      });
  });

  it('split → dragging the active tab onto the other slot flips sides', () => {
    // Before: A left (active), B right. Drop A on right → A right, B left.
    expect(resolveDropAction({ draggedId: 'A', target: 'content:right', activeId: 'A', split: splitABafter }))
      .toEqual({
        kind: 'apply',
        activeId: 'A',
        split: { other: 'B', side: 'before', direction: 'row', ratio: 0.5 },
      });
  });

  it('split → dragging the unfocused visible tab onto opposite slot promotes it', () => {
    // Before: A left (active), B right. Drop B on left → B left (active), A right.
    expect(resolveDropAction({ draggedId: 'B', target: 'content:left', activeId: 'A', split: splitABafter }))
      .toEqual({
        kind: 'apply',
        activeId: 'B',
        split: { other: 'A', side: 'after', direction: 'row', ratio: 0.5 },
      });
  });

  it('split → dragging a hidden tab onto a slot replaces that slot and activates it', () => {
    // Before: A left, B right. Drop hidden C on right → A left (now other), C right.
    expect(resolveDropAction({ draggedId: 'C', target: 'content:right', activeId: 'A', split: splitABafter }))
      .toEqual({
        kind: 'apply',
        activeId: 'C',
        split: { other: 'A', side: 'before', direction: 'row', ratio: 0.5 },
      });
  });

  it('preserves direction and ratio from the current split', () => {
    const custom: Split = { other: 'B', side: 'after', direction: 'column', ratio: 0.3 };
    const result = resolveDropAction({ draggedId: 'C', target: 'content:right', activeId: 'A', split: custom });
    expect(result).toEqual({
      kind: 'apply',
      activeId: 'C',
      split: { other: 'A', side: 'before', direction: 'column', ratio: 0.3 },
    });
  });
});
