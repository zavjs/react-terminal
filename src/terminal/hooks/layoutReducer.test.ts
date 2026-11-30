import { describe, it, expect } from 'vitest';
import { layoutReducer, visibleIdsOf, effectiveSplitOf, type LayoutState } from './layoutReducer';
import { SPLIT_RATIO_MIN, SPLIT_RATIO_MAX } from '../split/constants';
import type { Tab, Split } from '../split/types';

const tab = (id: string, extra?: Partial<Tab>): Tab => ({ id, label: id, ...extra });

const baseState = (overrides?: Partial<LayoutState>): LayoutState => ({
  tabList: [tab('A'), tab('B'), tab('C')],
  activeId: 'A',
  split: null,
  tabCounter: 4,
  narrow: false,
  ...overrides,
});

const rowSplit = (first: string, second: string, ratio = 0.5): Split =>
  ({ first, second, direction: 'row', ratio });

describe('visibleIdsOf / effectiveSplitOf', () => {
  it('visibleIdsOf returns [active] with no split', () => {
    expect(visibleIdsOf(baseState())).toEqual(['A']);
  });

  it('visibleIdsOf returns [first, second] in slot order', () => {
    expect(visibleIdsOf(baseState({ split: rowSplit('A', 'B') }))).toEqual(['A', 'B']);
    expect(visibleIdsOf(baseState({ split: rowSplit('B', 'A') }))).toEqual(['B', 'A']);
  });

  it('visibleIdsOf collapses to [active] when narrow, regardless of split', () => {
    expect(visibleIdsOf(baseState({ split: rowSplit('A', 'B'), narrow: true }))).toEqual(['A']);
  });

  it('effectiveSplitOf returns null when narrow', () => {
    expect(effectiveSplitOf(baseState({ split: rowSplit('A', 'B'), narrow: true }))).toBeNull();
    expect(effectiveSplitOf(baseState({ split: rowSplit('A', 'B'), narrow: false }))).not.toBeNull();
  });
});

describe('activate', () => {
  it('returns the same state object when activating the already-active tab (no unread to clear)', () => {
    const s = baseState();
    expect(layoutReducer(s, { type: 'activate', id: 'A' })).toBe(s);
  });

  it('clears unread for the already-active tab and returns a new state', () => {
    const s = baseState({ tabList: [tab('A', { unread: true }), tab('B'), tab('C')] });
    const next = layoutReducer(s, { type: 'activate', id: 'A' });
    expect(next).not.toBe(s);
    expect(next.tabList.find(t => t.id === 'A')!.unread).toBeFalsy();
  });

  it('activating the other visible pane only moves focus; slot occupants stay put', () => {
    const s = baseState({ split: rowSplit('A', 'B') });
    const next = layoutReducer(s, { type: 'activate', id: 'B' });
    expect(next.activeId).toBe('B');
    expect(next.split).toBe(s.split);
    expect(visibleIdsOf(next)).toEqual(['A', 'B']);
  });

  it('activating a hidden tab replaces the slot that held the previous active tab', () => {
    const s = baseState({ split: rowSplit('A', 'B') });
    const next = layoutReducer(s, { type: 'activate', id: 'C' });
    expect(next.activeId).toBe('C');
    expect(next.split).toEqual(rowSplit('C', 'B'));
  });

  it('activating a hidden tab clears unread for the tabs that become visible', () => {
    const s = baseState({
      split: rowSplit('A', 'B'),
      tabList: [tab('A'), tab('B', { unread: true }), tab('C', { unread: true })],
    });
    const next = layoutReducer(s, { type: 'activate', id: 'C' });
    expect(next.tabList.find(t => t.id === 'C')!.unread).toBeFalsy();
    expect(next.tabList.find(t => t.id === 'B')!.unread).toBeFalsy();
  });
});

describe('addTab and rename', () => {
  it('addTab appends a tab, activates it, increments the counter', () => {
    const s = baseState();
    const next = layoutReducer(s, { type: 'addTab', id: 'X' });
    expect(next.tabList.map(t => t.id)).toEqual(['A', 'B', 'C', 'X']);
    expect(next.tabList[3].label).toBe('Terminal 4');
    expect(next.activeId).toBe('X');
    expect(next.tabCounter).toBe(5);
  });

  it('rename returns the same state when the label is unchanged', () => {
    const s = baseState();
    expect(layoutReducer(s, { type: 'rename', id: 'A', label: 'A' })).toBe(s);
  });

  it('rename returns the same state when the tab does not exist', () => {
    const s = baseState();
    expect(layoutReducer(s, { type: 'rename', id: 'nope', label: 'X' })).toBe(s);
  });

  it('rename produces a new state when the label changes', () => {
    const s = baseState();
    const next = layoutReducer(s, { type: 'rename', id: 'A', label: 'Alpha' });
    expect(next).not.toBe(s);
    expect(next.tabList.find(t => t.id === 'A')!.label).toBe('Alpha');
  });
});

describe('closeTab', () => {
  it('returns the same state when only one tab remains', () => {
    const s = baseState({ tabList: [tab('A')] });
    expect(layoutReducer(s, { type: 'closeTab', id: 'A' })).toBe(s);
  });

  it('returns the same state for an unknown id', () => {
    const s = baseState();
    expect(layoutReducer(s, { type: 'closeTab', id: 'nope' })).toBe(s);
  });

  it('closing the focused side of a split collapses to the other visible tab', () => {
    const s = baseState({ split: rowSplit('A', 'B') });
    const next = layoutReducer(s, { type: 'closeTab', id: 'A' });
    expect(next.split).toBeNull();
    expect(next.activeId).toBe('B');
    expect(next.tabList.map(t => t.id)).toEqual(['B', 'C']);
  });

  it('never promotes a hidden tab even when one exists', () => {
    const s = baseState({ split: rowSplit('A', 'B') });
    const next = layoutReducer(s, { type: 'closeTab', id: 'A' });
    expect(next.activeId).toBe('B');
    expect(next.split).toBeNull();
  });

  it('closing the other visible split tab collapses the split; active stays', () => {
    const s = baseState({ split: rowSplit('A', 'B') });
    const next = layoutReducer(s, { type: 'closeTab', id: 'B' });
    expect(next.split).toBeNull();
    expect(next.activeId).toBe('A');
  });

  it('closing a hidden tab leaves split + activeId untouched', () => {
    const s = baseState({ split: rowSplit('A', 'B') });
    const next = layoutReducer(s, { type: 'closeTab', id: 'C' });
    expect(next.split).toBe(s.split);
    expect(next.activeId).toBe('A');
    expect(next.tabList.map(t => t.id)).toEqual(['A', 'B']);
  });

  it('closing the focused tab with no split picks the next remaining tab', () => {
    const s = baseState();
    const next = layoutReducer(s, { type: 'closeTab', id: 'A' });
    expect(next.activeId).toBe('B');
    expect(next.tabList.map(t => t.id)).toEqual(['B', 'C']);
  });
});

describe('markUnread', () => {
  it('marks a hidden tab unread', () => {
    const s = baseState();
    const next = layoutReducer(s, { type: 'markUnread', id: 'B' });
    expect(next.tabList.find(t => t.id === 'B')!.unread).toBe(true);
  });

  it('returns the same state when the tab is already visible', () => {
    const s = baseState({ split: rowSplit('A', 'B') });
    expect(layoutReducer(s, { type: 'markUnread', id: 'B' })).toBe(s);
    expect(layoutReducer(s, { type: 'markUnread', id: 'A' })).toBe(s);
  });

  it('narrow hides the other-pane tab, so markUnread now applies to it', () => {
    const s = baseState({ split: rowSplit('A', 'B'), narrow: true });
    const next = layoutReducer(s, { type: 'markUnread', id: 'B' });
    expect(next.tabList.find(t => t.id === 'B')!.unread).toBe(true);
  });

  it('returns the same state when the tab is already unread', () => {
    const s = baseState({ tabList: [tab('A'), tab('B', { unread: true }), tab('C')] });
    expect(layoutReducer(s, { type: 'markUnread', id: 'B' })).toBe(s);
  });
});

describe('setRatio', () => {
  it('returns the same state when there is no split', () => {
    const s = baseState();
    expect(layoutReducer(s, { type: 'setRatio', ratio: 0.3 })).toBe(s);
  });

  it('clamps below the min', () => {
    const s = baseState({ split: rowSplit('A', 'B', 0.5) });
    const next = layoutReducer(s, { type: 'setRatio', ratio: 0.01 });
    expect(next.split!.ratio).toBe(SPLIT_RATIO_MIN);
  });

  it('clamps above the max', () => {
    const s = baseState({ split: rowSplit('A', 'B', 0.5) });
    const next = layoutReducer(s, { type: 'setRatio', ratio: 0.99 });
    expect(next.split!.ratio).toBe(SPLIT_RATIO_MAX);
  });

  it('returns the same state when the ratio did not change (after clamping)', () => {
    const s = baseState({ split: rowSplit('A', 'B', 0.5) });
    expect(layoutReducer(s, { type: 'setRatio', ratio: 0.5 })).toBe(s);
  });
});

describe('setNarrow', () => {
  it('returns the same state when narrow does not change', () => {
    const s = baseState({ narrow: false });
    expect(layoutReducer(s, { type: 'setNarrow', narrow: false })).toBe(s);
  });

  it('entering narrow mode does not touch unread flags', () => {
    const s = baseState({
      split: rowSplit('A', 'B'),
      tabList: [tab('A'), tab('B', { unread: true }), tab('C')],
    });
    const next = layoutReducer(s, { type: 'setNarrow', narrow: true });
    expect(next.narrow).toBe(true);
    expect(next.tabList.find(t => t.id === 'B')!.unread).toBe(true);
  });

  it('leaving narrow clears unread for tabs that become visible again', () => {
    const s = baseState({
      split: rowSplit('A', 'B'),
      narrow: true,
      tabList: [tab('A'), tab('B', { unread: true }), tab('C', { unread: true })],
    });
    const next = layoutReducer(s, { type: 'setNarrow', narrow: false });
    expect(next.narrow).toBe(false);
    expect(next.tabList.find(t => t.id === 'B')!.unread).toBeFalsy();
    expect(next.tabList.find(t => t.id === 'C')!.unread).toBe(true);
  });
});

describe('applyDropAction', () => {
  it('noop returns the same state', () => {
    const s = baseState();
    expect(layoutReducer(s, { type: 'applyDropAction', action: { kind: 'noop' } })).toBe(s);
  });

  it('apply updates activeId + split and clears unread for the new visibles', () => {
    const s = baseState({ tabList: [tab('A'), tab('B', { unread: true }), tab('C')] });
    const next = layoutReducer(s, {
      type: 'applyDropAction',
      action: { kind: 'apply', activeId: 'B', split: rowSplit('A', 'B') },
    });
    expect(next.activeId).toBe('B');
    expect(next.split).toEqual(rowSplit('A', 'B'));
    expect(next.tabList.find(t => t.id === 'B')!.unread).toBeFalsy();
  });
});
