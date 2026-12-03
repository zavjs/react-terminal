import { describe, it, expect } from 'vitest';
import { toLayoutSnapshot } from './layoutSnapshot';
import type { LayoutState } from './layoutReducer';
import type { Tab, Split } from '../split/types';

const tab = (id: string, extra?: Partial<Tab>): Tab => ({ id, key: id, label: id, ...extra });

const baseState = (overrides?: Partial<LayoutState>): LayoutState => ({
  tabList: [tab('a', { key: 'alpha' }), tab('b', { key: 'bravo' }), tab('c', { key: 'tab-2' })],
  activeId: 'a',
  split: null,
  tabCounter: 4,
  keyCounter: 3,
  issuedKeys: new Set(['alpha', 'bravo', 'tab-2']),
  narrow: false,
  ...overrides,
});

const rowSplit = (first: string, second: string, ratio = 0.5): Split =>
  ({ first, second, direction: 'row', ratio });

describe('toLayoutSnapshot', () => {
  it('uses keys for activeTab and each tab entry', () => {
    const snap = toLayoutSnapshot(baseState());
    expect(snap.activeTab).toBe('alpha');
    expect(snap.tabs.map(t => t.key)).toEqual(['alpha', 'bravo', 'tab-2']);
  });

  it('labels the active tab with active=true and others false', () => {
    const snap = toLayoutSnapshot(baseState());
    expect(snap.tabs.map(t => t.active)).toEqual([true, false, false]);
  });

  it('marks both split panes visible', () => {
    const snap = toLayoutSnapshot(baseState({ split: rowSplit('a', 'b') }));
    const byKey = new Map(snap.tabs.map(t => [t.key, t]));
    expect(byKey.get('alpha')!.visible).toBe(true);
    expect(byKey.get('bravo')!.visible).toBe(true);
    expect(byKey.get('tab-2')!.visible).toBe(false);
  });

  it('under narrow mode only the active tab is visible', () => {
    const snap = toLayoutSnapshot(baseState({ split: rowSplit('a', 'b'), narrow: true }));
    const byKey = new Map(snap.tabs.map(t => [t.key, t]));
    expect(byKey.get('alpha')!.visible).toBe(true);
    expect(byKey.get('bravo')!.visible).toBe(false);
    expect(snap.narrow).toBe(true);
  });

  it('exposes split with keys and current ratio when no override is given', () => {
    const snap = toLayoutSnapshot(baseState({ split: rowSplit('a', 'b', 0.3) }));
    expect(snap.split).toEqual({ direction: 'row', first: 'alpha', second: 'bravo', ratio: 0.3 });
  });

  it('split is null when no split exists', () => {
    expect(toLayoutSnapshot(baseState()).split).toBeNull();
  });

  it('publishedRatio overrides split.ratio', () => {
    const snap = toLayoutSnapshot(baseState({ split: rowSplit('a', 'b', 0.42) }), 0.7);
    expect(snap.split!.ratio).toBe(0.7);
  });

  it('is deep-frozen', () => {
    const snap = toLayoutSnapshot(baseState({ split: rowSplit('a', 'b') }));
    expect(Object.isFrozen(snap)).toBe(true);
    expect(Object.isFrozen(snap.tabs)).toBe(true);
    expect(Object.isFrozen(snap.tabs[0])).toBe(true);
    expect(Object.isFrozen(snap.split!)).toBe(true);
  });

  it('propagates unread flags', () => {
    const snap = toLayoutSnapshot(baseState({
      tabList: [tab('a', { key: 'alpha', unread: true }), tab('b', { key: 'bravo' })],
    }));
    const byKey = new Map(snap.tabs.map(t => [t.key, t]));
    expect(byKey.get('alpha')!.unread).toBe(true);
    expect(byKey.get('bravo')!.unread).toBe(false);
  });
});
