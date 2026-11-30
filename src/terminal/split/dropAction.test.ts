import { describe, it, expect } from 'vitest';
import { resolveDropAction } from './dropAction';
import type { Split } from './types';

const noSplit: Split = null;
const rowAB: Split    = { first: 'A', second: 'B', direction: 'row', ratio: 0.5 };
const rowBA: Split    = { first: 'B', second: 'A', direction: 'row', ratio: 0.5 };
const colAB: Split    = { first: 'A', second: 'B', direction: 'column', ratio: 0.5 };

describe('resolveDropAction: center drops (promote to sole pane)', () => {
  it('no-op when dragging the already-sole pane onto center', () => {
    expect(resolveDropAction({ draggedId: 'A', target: 'content:center', activeId: 'A', split: noSplit }))
      .toEqual({ kind: 'noop' });
  });

  it('collapses the split onto the dragged tab (visible, hidden, active, or other)', () => {
    expect(resolveDropAction({ draggedId: 'A', target: 'content:center', activeId: 'A', split: rowAB }))
      .toEqual({ kind: 'apply', activeId: 'A', split: null });
    expect(resolveDropAction({ draggedId: 'B', target: 'content:center', activeId: 'A', split: rowAB }))
      .toEqual({ kind: 'apply', activeId: 'B', split: null });
    expect(resolveDropAction({ draggedId: 'C', target: 'content:center', activeId: 'A', split: rowAB }))
      .toEqual({ kind: 'apply', activeId: 'C', split: null });
  });
});

describe('resolveDropAction: no-op requires same slot AND same orientation', () => {
  it('dragging the active tab onto its own slot is a no-op (no split)', () => {
    expect(resolveDropAction({ draggedId: 'A', target: 'content:left', activeId: 'A', split: noSplit }))
      .toEqual({ kind: 'noop' });
    expect(resolveDropAction({ draggedId: 'A', target: 'content:right', activeId: 'A', split: noSplit }))
      .toEqual({ kind: 'noop' });
    expect(resolveDropAction({ draggedId: 'A', target: 'content:top', activeId: 'A', split: noSplit }))
      .toEqual({ kind: 'noop' });
    expect(resolveDropAction({ draggedId: 'A', target: 'content:bottom', activeId: 'A', split: noSplit }))
      .toEqual({ kind: 'noop' });
  });

  it('matching slot + matching orientation is a no-op', () => {
    expect(resolveDropAction({ draggedId: 'A', target: 'content:left', activeId: 'A', split: rowAB }))
      .toEqual({ kind: 'noop' });
    expect(resolveDropAction({ draggedId: 'B', target: 'content:right', activeId: 'A', split: rowAB }))
      .toEqual({ kind: 'noop' });
    expect(resolveDropAction({ draggedId: 'A', target: 'content:top', activeId: 'A', split: colAB }))
      .toEqual({ kind: 'noop' });
    expect(resolveDropAction({ draggedId: 'B', target: 'content:bottom', activeId: 'A', split: colAB }))
      .toEqual({ kind: 'noop' });
  });

  it('matching slot but different orientation flips the split (not a no-op)', () => {
    // B is already in the second (right) slot of a row split. Drop B on
    // bottom should pivot the split to column with B in the second slot.
    const next = resolveDropAction({ draggedId: 'B', target: 'content:bottom', activeId: 'A', split: rowAB });
    expect(next).toEqual({
      kind: 'apply',
      activeId: 'B',
      split: { first: 'A', second: 'B', direction: 'column', ratio: 0.5 },
    });
  });
});

describe('resolveDropAction: splits and swaps', () => {
  it('row split from no split (drop right → A left, B right)', () => {
    expect(resolveDropAction({ draggedId: 'B', target: 'content:right', activeId: 'A', split: noSplit }))
      .toEqual({
        kind: 'apply',
        activeId: 'B',
        split: { first: 'A', second: 'B', direction: 'row', ratio: 0.5 },
      });
  });

  it('column split from no split (drop bottom → A top, B bottom)', () => {
    expect(resolveDropAction({ draggedId: 'B', target: 'content:bottom', activeId: 'A', split: noSplit }))
      .toEqual({
        kind: 'apply',
        activeId: 'B',
        split: { first: 'A', second: 'B', direction: 'column', ratio: 0.5 },
      });
  });

  it('column split from no split (drop top → B top, A bottom)', () => {
    expect(resolveDropAction({ draggedId: 'B', target: 'content:top', activeId: 'A', split: noSplit }))
      .toEqual({
        kind: 'apply',
        activeId: 'B',
        split: { first: 'B', second: 'A', direction: 'column', ratio: 0.5 },
      });
  });

  it('dragging the active tab onto the other slot swaps occupants (same orientation)', () => {
    expect(resolveDropAction({ draggedId: 'A', target: 'content:right', activeId: 'A', split: rowAB }))
      .toEqual({
        kind: 'apply',
        activeId: 'A',
        split: { first: 'B', second: 'A', direction: 'row', ratio: 0.5 },
      });
  });

  it('dragging the unfocused visible tab onto the opposite slot promotes it', () => {
    expect(resolveDropAction({ draggedId: 'B', target: 'content:left', activeId: 'A', split: rowAB }))
      .toEqual({
        kind: 'apply',
        activeId: 'B',
        split: { first: 'B', second: 'A', direction: 'row', ratio: 0.5 },
      });
  });

  it('dragging a hidden tab replaces the target slot and activates it', () => {
    expect(resolveDropAction({ draggedId: 'C', target: 'content:right', activeId: 'A', split: rowAB }))
      .toEqual({
        kind: 'apply',
        activeId: 'C',
        split: { first: 'A', second: 'C', direction: 'row', ratio: 0.5 },
      });
  });

  it('dropping the active tab on its row-reversed slot still swaps (B at first, A at second, drop A on left)', () => {
    expect(resolveDropAction({ draggedId: 'A', target: 'content:left', activeId: 'A', split: rowBA }))
      .toEqual({
        kind: 'apply',
        activeId: 'A',
        split: { first: 'A', second: 'B', direction: 'row', ratio: 0.5 },
      });
  });

  it('switching orientation resets ratio to 0.5', () => {
    // Current row split at 0.3. Flip to column via "bottom".
    const skewed: Split = { first: 'A', second: 'B', direction: 'row', ratio: 0.3 };
    const next = resolveDropAction({ draggedId: 'B', target: 'content:bottom', activeId: 'A', split: skewed });
    expect(next).toEqual({
      kind: 'apply',
      activeId: 'B',
      split: { first: 'A', second: 'B', direction: 'column', ratio: 0.5 },
    });
  });

  it('keeps the current ratio when orientation does not change', () => {
    const skewed: Split = { first: 'A', second: 'B', direction: 'row', ratio: 0.3 };
    const next = resolveDropAction({ draggedId: 'C', target: 'content:right', activeId: 'A', split: skewed });
    expect(next).toEqual({
      kind: 'apply',
      activeId: 'C',
      split: { first: 'A', second: 'C', direction: 'row', ratio: 0.3 },
    });
  });
});
