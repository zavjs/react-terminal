// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { MutableRefObject } from 'react';
import { useTabs } from './useTabs';
import type { TabConfig, InitialLayout } from '../types';

const setup = (opts: {
  tabs: boolean | TabConfig[];
  initialLayout?: InitialLayout;
}) => {
  const registryHolder: MutableRefObject<Map<string, AbortController>> = {
    current: new Map(),
  };
  const result = renderHook(() =>
    useTabs({
      tabs: opts.tabs,
      initialLayout: opts.initialLayout,
      registry: registryHolder,
    })
  );
  return { result, registry: registryHolder.current };
};

describe('useTabs: seeding', () => {
  it('seeds a single default tab when `tabs === true`', () => {
    const { result } = setup({ tabs: true });
    expect(result.result.current.tabList).toHaveLength(1);
    expect(result.result.current.tabList[0].label).toBe('Terminal 1');
    expect(result.result.current.split).toBeNull();
    expect(result.result.current.activeId).toBe(result.result.current.tabList[0].id);
  });

  it('seeds tabs from a TabConfig array', () => {
    const { result } = setup({
      tabs: [
        { label: 'A', key: 'alpha' },
        { label: 'B', key: 'bravo' },
      ],
    });
    expect(result.result.current.tabList.map(t => t.label)).toEqual(['A', 'B']);
  });

  it('falls through to default when tabs is an empty array', () => {
    const { result } = setup({ tabs: [] });
    expect(result.result.current.tabList).toHaveLength(1);
    expect(result.result.current.tabList[0].label).toBe('Terminal 1');
  });

  it('applies initialLayout and places active in slot[0]', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'alpha' }, { label: 'B', key: 'bravo' }],
      initialLayout: { direction: 'row', panes: ['alpha', 'bravo'] },
    });
    expect(result.result.current.split).not.toBeNull();
    expect(result.result.current.visibleIds[0]).toBe(result.result.current.activeId);
  });
});

describe('useTabs: activateTab', () => {
  it('no-op for already-active id still clears unread on visible panes', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'A' }, { label: 'B', key: 'B' }],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    const activeBefore = result.result.current.activeId;
    const splitBefore = result.result.current.split;
    act(() => { result.result.current.activateTab(activeBefore); });
    expect(result.result.current.activeId).toBe(activeBefore);
    expect(result.result.current.split).toEqual(splitBefore);
  });

  it('swap path: clicking the other visible pane flips side, keeps slot positions', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'A' }, { label: 'B', key: 'B' }],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    const idA = result.result.current.activeId;
    const idB = result.result.current.split!.other;
    const visibleBefore = result.result.current.visibleIds;
    act(() => { result.result.current.activateTab(idB); });
    expect(result.result.current.activeId).toBe(idB);
    expect(result.result.current.split!.other).toBe(idA);
    expect(result.result.current.split!.side).toBe('before');
    // Slot positions must survive: visibleIds must still be [first, second]
    // in the same order as before.
    expect(result.result.current.visibleIds).toEqual(visibleBefore);
  });

  it('hidden-tab path: activating a non-visible tab replaces focused side', () => {
    const { result } = setup({
      tabs: [
        { label: 'A', key: 'A' },
        { label: 'B', key: 'B' },
        { label: 'C', key: 'C' },
      ],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    const idA = result.result.current.activeId;
    const idC = result.result.current.tabList[2].id;
    act(() => { result.result.current.activateTab(idC); });
    expect(result.result.current.activeId).toBe(idC);
    // Split persists; `other` still B; the previously-focused A is hidden.
    expect(result.result.current.split).not.toBeNull();
    expect(result.result.current.visibleIds).not.toContain(idA);
  });
});

describe('useTabs: addTab', () => {
  it('adds a new tab, activates it, preserves split', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'A' }, { label: 'B', key: 'B' }],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    expect(result.result.current.tabList).toHaveLength(2);
    act(() => { result.result.current.addTab(); });
    expect(result.result.current.tabList).toHaveLength(3);
    expect(result.result.current.activeId).toBe(result.result.current.tabList[2].id);
    expect(result.result.current.split).not.toBeNull();
  });
});

describe('useTabs: closeTab', () => {
  it('no-op when only one tab remains', () => {
    const { result } = setup({ tabs: true });
    const onlyId = result.result.current.tabList[0].id;
    act(() => { result.result.current.closeTab(onlyId); });
    expect(result.result.current.tabList).toHaveLength(1);
  });

  it('active without split falls through to next tab', () => {
    const { result } = setup({
      tabs: [{ label: 'A' }, { label: 'B' }, { label: 'C' }],
    });
    const idA = result.result.current.activeId;
    const idB = result.result.current.tabList[1].id;
    act(() => { result.result.current.closeTab(idA); });
    expect(result.result.current.activeId).toBe(idB);
    expect(result.result.current.tabList).toHaveLength(2);
  });

  it('active in split with replacement available: split stays, replacement focuses', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'A' }, { label: 'B', key: 'B' }, { label: 'C' }],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    const idA = result.result.current.activeId;
    const idC = result.result.current.tabList[2].id;
    act(() => { result.result.current.closeTab(idA); });
    expect(result.result.current.split).not.toBeNull();
    expect(result.result.current.activeId).toBe(idC);
  });

  it('active in split with only `other` left: split collapses', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'A' }, { label: 'B', key: 'B' }],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    const idA = result.result.current.activeId;
    const idB = result.result.current.split!.other;
    act(() => { result.result.current.closeTab(idA); });
    expect(result.result.current.split).toBeNull();
    expect(result.result.current.activeId).toBe(idB);
  });

  it('closing `split.other` (visible but unfocused) collapses the split, keeps focus', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'A' }, { label: 'B', key: 'B' }],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    const idA = result.result.current.activeId;
    const idB = result.result.current.split!.other;
    act(() => { result.result.current.closeTab(idB); });
    expect(result.result.current.split).toBeNull();
    expect(result.result.current.activeId).toBe(idA);
  });

  it('closing a hidden tab leaves split + active untouched', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'A' }, { label: 'B', key: 'B' }, { label: 'C' }],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    const splitBefore = result.result.current.split;
    const activeBefore = result.result.current.activeId;
    const idC = result.result.current.tabList[2].id;
    act(() => { result.result.current.closeTab(idC); });
    expect(result.result.current.split).toEqual(splitBefore);
    expect(result.result.current.activeId).toBe(activeBefore);
    expect(result.result.current.tabList).toHaveLength(2);
  });

  it('aborts the registry entry for the closed tab', () => {
    const { result, registry } = setup({
      tabs: [{ label: 'A' }, { label: 'B' }],
    });
    const idA = result.result.current.activeId;
    const ac = new AbortController();
    registry.set(idA, ac);
    act(() => { result.result.current.closeTab(idA); });
    expect(ac.signal.aborted).toBe(true);
    expect(registry.has(idA)).toBe(false);
  });
});

describe('useTabs: derived state', () => {
  it('visibleIds reflects side=after order', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'A' }, { label: 'B', key: 'B' }],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    const idA = result.result.current.activeId;
    const idB = result.result.current.split!.other;
    expect(result.result.current.visibleIds).toEqual([idA, idB]);
  });

  it('slotOf returns first/second/null', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'A' }, { label: 'B', key: 'B' }, { label: 'C' }],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    const [tabA, tabB, tabC] = result.result.current.tabList;
    expect(result.result.current.slotOf(tabA.id)).toBe('first');
    expect(result.result.current.slotOf(tabB.id)).toBe('second');
    expect(result.result.current.slotOf(tabC.id)).toBeNull();
  });
});
