import { describe, it, expect } from 'vitest';
import { resolveInitialLayout } from './resolveInitialLayout';
import { SPLIT_RATIO_MIN, SPLIT_RATIO_MAX } from './constants';
import type { Tab } from './types';
import type { TabConfig } from '../types';

const makeTabs = (): Tab[] => [
  { id: 'id-0', key: 'alpha', label: 'A' },
  { id: 'id-1', key: 'bravo', label: 'B' },
  { id: 'id-2', key: 'tab-2', label: 'C' },
];

const configs: TabConfig[] = [
  { label: 'A', key: 'alpha' },
  { label: 'B', key: 'bravo' },
  { label: 'C' },
];

describe('resolveInitialLayout', () => {
  it('falls back to single pane when initialLayout is undefined', () => {
    const tabs = makeTabs();
    expect(resolveInitialLayout(tabs, configs, undefined)).toEqual({
      activeId: 'id-0',
      split: null,
    });
  });

  it('falls back to single pane when fewer than 2 tabs', () => {
    const single: Tab[] = [{ id: 'only', key: 'alpha', label: 'A' }];
    expect(resolveInitialLayout(single, [configs[0]], {
      direction: 'row',
      panes: [0, 1],
    })).toEqual({ activeId: 'only', split: null });
  });

  it('resolves via numeric indices', () => {
    const tabs = makeTabs();
    const result = resolveInitialLayout(tabs, configs, {
      direction: 'row',
      panes: [0, 2],
    });
    expect(result.activeId).toBe('id-0');
    expect(result.split).toEqual({
      first: 'id-0',
      second: 'id-2',
      direction: 'row',
      ratio: 0.5,
    });
  });

  it('resolves via string keys', () => {
    const tabs = makeTabs();
    const result = resolveInitialLayout(tabs, configs, {
      direction: 'column',
      panes: ['bravo', 'alpha'],
    });
    expect(result.activeId).toBe('id-1');
    expect(result.split?.first).toBe('id-1');
    expect(result.split?.second).toBe('id-0');
    expect(result.split?.direction).toBe('column');
  });

  it('resolves mixed key + index refs', () => {
    const tabs = makeTabs();
    const result = resolveInitialLayout(tabs, configs, {
      direction: 'row',
      panes: ['alpha', 1],
    });
    expect(result.activeId).toBe('id-0');
    expect(result.split?.first).toBe('id-0');
    expect(result.split?.second).toBe('id-1');
  });

  it('falls back when first and second resolve to the same tab', () => {
    const tabs = makeTabs();
    const result = resolveInitialLayout(tabs, configs, {
      direction: 'row',
      panes: [0, 'alpha'],
    });
    expect(result.split).toBeNull();
    expect(result.activeId).toBe('id-0');
  });

  it('falls back when a key cannot be resolved', () => {
    const tabs = makeTabs();
    const result = resolveInitialLayout(tabs, configs, {
      direction: 'row',
      panes: ['alpha', 'missing'],
    });
    expect(result.split).toBeNull();
  });

  it('falls back when a numeric index is out of range', () => {
    const tabs = makeTabs();
    const result = resolveInitialLayout(tabs, configs, {
      direction: 'row',
      panes: [0, 99],
    });
    expect(result.split).toBeNull();
  });

  it('defaults ratio to 0.5 when not specified', () => {
    const tabs = makeTabs();
    const result = resolveInitialLayout(tabs, configs, {
      direction: 'row',
      panes: [0, 1],
    });
    expect(result.split?.ratio).toBe(0.5);
  });

  it('clamps an out-of-bounds ratio', () => {
    const tabs = makeTabs();
    const resultLow = resolveInitialLayout(tabs, configs, {
      direction: 'row',
      panes: [0, 1],
      ratio: 0.01,
    });
    expect(resultLow.split?.ratio).toBe(SPLIT_RATIO_MIN);
    const resultHigh = resolveInitialLayout(tabs, configs, {
      direction: 'row',
      panes: [0, 1],
      ratio: 0.99,
    });
    expect(resultHigh.split?.ratio).toBe(SPLIT_RATIO_MAX);
  });
});
