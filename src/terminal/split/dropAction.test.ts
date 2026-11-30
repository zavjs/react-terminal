import { describe, it, expect } from 'vitest';
import { resolveDropAction } from './dropAction';
import type { Split } from './types';

const noSplit: Split = null;
// A on left (first), B on right (second). activeId = 'A'.
const splitAB: Split = { first: 'A', second: 'B', direction: 'row', ratio: 0.5 };
// A on right (second), B on left (first). activeId = 'A'.
const splitBA: Split = { first: 'B', second: 'A', direction: 'row', ratio: 0.5 };

describe('resolveDropAction: center drops (promote to sole pane)', () => {
  it('no-op when dragging the already-sole pane onto center', () => {
    expect(resolveDropAction({ draggedId: 'A', target: 'content:center', activeId: 'A', split: noSplit }))
      .toEqual({ kind: 'noop' });
  });

  it('collapses the split onto the dragged active tab', () => {
    expect(resolveDropAction({ draggedId: 'A', target: 'content:center', activeId: 'A', split: splitAB }))
      .toEqual({ kind: 'apply', activeId: 'A', split: null });
  });

  it('collapses the split onto the dragged unfocused visible tab', () => {
    expect(resolveDropAction({ draggedId: 'B', target: 'content:center', activeId: 'A', split: splitAB }))
      .toEqual({ kind: 'apply', activeId: 'B', split: null });
  });

  it('collapses onto a dragged hidden tab', () => {
    expect(resolveDropAction({ draggedId: 'C', target: 'content:center', activeId: 'A', split: splitAB }))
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

  it('dragging the active tab (first slot) onto left is a no-op', () => {
    expect(resolveDropAction({ draggedId: 'A', target: 'content:left', activeId: 'A', split: splitAB }))
      .toEqual({ kind: 'noop' });
  });

  it('dragging the unfocused visible tab onto its own slot is a no-op', () => {
    expect(resolveDropAction({ draggedId: 'B', target: 'content:right', activeId: 'A', split: splitAB }))
      .toEqual({ kind: 'noop' });
    expect(resolveDropAction({ draggedId: 'B', target: 'content:left', activeId: 'A', split: splitBA }))
      .toEqual({ kind: 'noop' });
  });
});

describe('resolveDropAction: splits and swaps', () => {
  it('no split + hidden tab on right opens a split with active on left', () => {
    expect(resolveDropAction({ draggedId: 'B', target: 'content:right', activeId: 'A', split: noSplit }))
      .toEqual({
        kind: 'apply',
        activeId: 'B',
        split: { first: 'A', second: 'B', direction: 'row', ratio: 0.5 },
      });
  });

  it('no split + hidden tab on left opens a split with active on right', () => {
    expect(resolveDropAction({ draggedId: 'B', target: 'content:left', activeId: 'A', split: noSplit }))
      .toEqual({
        kind: 'apply',
        activeId: 'B',
        split: { first: 'B', second: 'A', direction: 'row', ratio: 0.5 },
      });
  });

  it('dragging the active tab onto the other slot swaps slot occupants', () => {
    // Before: A first (active), B second. Drop A on right → A second, B first.
    expect(resolveDropAction({ draggedId: 'A', target: 'content:right', activeId: 'A', split: splitAB }))
      .toEqual({
        kind: 'apply',
        activeId: 'A',
        split: { first: 'B', second: 'A', direction: 'row', ratio: 0.5 },
      });
  });

  it('dragging the unfocused visible tab onto opposite slot swaps + promotes it', () => {
    // Before: A first (active), B second. Drop B on left → B first (active), A second.
    expect(resolveDropAction({ draggedId: 'B', target: 'content:left', activeId: 'A', split: splitAB }))
      .toEqual({
        kind: 'apply',
        activeId: 'B',
        split: { first: 'B', second: 'A', direction: 'row', ratio: 0.5 },
      });
  });

  it('dragging a hidden tab onto a slot replaces that slot and activates it', () => {
    // Before: A first, B second. Drop hidden C on right → A first, C second (active).
    expect(resolveDropAction({ draggedId: 'C', target: 'content:right', activeId: 'A', split: splitAB }))
      .toEqual({
        kind: 'apply',
        activeId: 'C',
        split: { first: 'A', second: 'C', direction: 'row', ratio: 0.5 },
      });
  });

  it('preserves direction and ratio from the current split', () => {
    const custom: Split = { first: 'A', second: 'B', direction: 'column', ratio: 0.3 };
    const result = resolveDropAction({ draggedId: 'C', target: 'content:right', activeId: 'A', split: custom });
    expect(result).toEqual({
      kind: 'apply',
      activeId: 'C',
      split: { first: 'A', second: 'C', direction: 'column', ratio: 0.3 },
    });
  });
});
