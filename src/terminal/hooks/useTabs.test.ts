// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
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

  it('applies initialLayout and places active in the first slot', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'alpha' }, { label: 'B', key: 'bravo' }],
      initialLayout: { direction: 'row', panes: ['alpha', 'bravo'] },
    });
    expect(result.result.current.split).not.toBeNull();
    expect(result.result.current.visibleIds[0]).toBe(result.result.current.activeId);
  });
});

describe('useTabs: activateTab', () => {
  it('activating the already-active tab is a no-op', () => {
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

  it('activating the other visible pane only moves focus; slot occupants stay put', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'A' }, { label: 'B', key: 'B' }],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    const idA = result.result.current.activeId;
    const idB = result.result.current.split!.second;
    const visibleBefore = result.result.current.visibleIds;
    const splitBefore = result.result.current.split;
    act(() => { result.result.current.activateTab(idB); });
    expect(result.result.current.activeId).toBe(idB);
    expect(result.result.current.split).toEqual(splitBefore);
    expect(result.result.current.visibleIds).toEqual(visibleBefore);
    expect(visibleBefore).toEqual([idA, idB]);
  });

  it('activating a hidden tab replaces the slot that held the previous active tab', () => {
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
    expect(result.result.current.split).not.toBeNull();
    expect(result.result.current.split!.first).toBe(idC);
    expect(result.result.current.visibleIds).not.toContain(idA);
  });
});

describe('useTabs: tab keys', () => {
  it('keeps the configured key when provided', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'alpha' }, { label: 'B', key: 'bravo' }],
    });
    expect(result.result.current.tabList.map(t => t.key)).toEqual(['alpha', 'bravo']);
  });

  it('falls back to tab-<index> keys when a config entry omits key', () => {
    const { result } = setup({
      tabs: [{ label: 'A' }, { label: 'B', key: 'bravo' }, { label: 'C' }],
    });
    expect(result.result.current.tabList.map(t => t.key)).toEqual(['tab-0', 'bravo', 'tab-2']);
  });

  it('uses tab-0 for the default single tab (tabs === true)', () => {
    const { result } = setup({ tabs: true });
    expect(result.result.current.tabList[0].key).toBe('tab-0');
  });

  it('addTab uses the shared counter that continues past seeded tabs and never reuses', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'alpha' }, { label: 'B' }],
    });
    act(() => { result.result.current.addTab(); });
    expect(result.result.current.tabList[2].key).toBe('tab-2');
    const openedId = result.result.current.tabList[2].id;
    act(() => { result.result.current.closeTab(openedId); });
    act(() => { result.result.current.addTab(); });
    const lastKey = result.result.current.tabList[result.result.current.tabList.length - 1].key;
    expect(lastKey).toBe('tab-3');
  });

  it('addTab skips a `tab-<n>` key that was reserved by TabConfig', () => {
    const { result } = setup({
      // Seeded entry 0 defaults to `tab-0`; the explicit `tab-5` reserves 5.
      tabs: [{ label: 'A' }, { label: 'B', key: 'tab-5' }],
    });
    // Counter starts at inputs.length = 2. First addTab wants tab-2 (free),
    // then tab-3, tab-4 — but tab-5 is reserved, so the fourth new tab should
    // be tab-6, not tab-5.
    act(() => { result.result.current.addTab(); });
    act(() => { result.result.current.addTab(); });
    act(() => { result.result.current.addTab(); });
    act(() => { result.result.current.addTab(); });
    const keys = result.result.current.tabList.map(t => t.key);
    expect(keys).toContain('tab-5');
    expect(keys).toContain('tab-6');
    // All unique.
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('warns in dev when TabConfig has duplicate explicit keys', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    setup({ tabs: [{ label: 'A', key: 'alpha' }, { label: 'B', key: 'alpha' }] });
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Duplicate tab keys'),
    );
    warn.mockRestore();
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

  it('closing a focused tab without a split picks the next remaining tab', () => {
    const { result } = setup({
      tabs: [{ label: 'A' }, { label: 'B' }, { label: 'C' }],
    });
    const idA = result.result.current.activeId;
    const idB = result.result.current.tabList[1].id;
    act(() => { result.result.current.closeTab(idA); });
    expect(result.result.current.activeId).toBe(idB);
    expect(result.result.current.tabList).toHaveLength(2);
  });

  it('closing the focused side of a split collapses to the other visible tab (never promotes a hidden one)', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'A' }, { label: 'B', key: 'B' }, { label: 'C' }],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    const idA = result.result.current.activeId;
    const idB = result.result.current.split!.second;
    act(() => { result.result.current.closeTab(idA); });
    expect(result.result.current.split).toBeNull();
    expect(result.result.current.activeId).toBe(idB);
  });

  it('closing the other visible split tab collapses the split; active stays', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'A' }, { label: 'B', key: 'B' }],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    const idA = result.result.current.activeId;
    const idB = result.result.current.split!.second;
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
  it('visibleIds reflects slot order [first, second]', () => {
    const { result } = setup({
      tabs: [{ label: 'A', key: 'A' }, { label: 'B', key: 'B' }],
      initialLayout: { direction: 'row', panes: ['A', 'B'] },
    });
    const idA = result.result.current.activeId;
    const idB = result.result.current.split!.second;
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
