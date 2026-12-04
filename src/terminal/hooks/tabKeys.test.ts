import { describe, it, expect } from 'vitest';
import { nextGeneratedKey, seedTabKeys } from './tabKeys';

describe('nextGeneratedKey', () => {
  it('picks tab-<counter> when it is unused', () => {
    expect(nextGeneratedKey(new Set(), 0)).toEqual({ key: 'tab-0', nextCounter: 1 });
  });

  it('skips any tab-<n> already in use and advances the counter past it', () => {
    const used = new Set(['tab-0', 'tab-1', 'tab-2']);
    expect(nextGeneratedKey(used, 0)).toEqual({ key: 'tab-3', nextCounter: 4 });
  });

  it('respects the caller counter when it is already past used keys', () => {
    expect(nextGeneratedKey(new Set(['tab-0']), 7)).toEqual({ key: 'tab-7', nextCounter: 8 });
  });
});

describe('seedTabKeys', () => {
  it('generates tab-<index> when no explicit keys are provided', () => {
    const { tabs, keyCounter, duplicates } = seedTabKeys([
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ]);
    expect(tabs.map(t => t.key)).toEqual(['tab-0', 'tab-1']);
    expect(keyCounter).toBe(2);
    expect(duplicates).toEqual([]);
  });

  it('keeps explicit keys as-is', () => {
    const { tabs } = seedTabKeys([
      { id: 'a', cfg: { label: 'A', key: 'alpha' }, label: 'A' },
      { id: 'b', cfg: { label: 'B', key: 'bravo' }, label: 'B' },
    ]);
    expect(tabs.map(t => t.key)).toEqual(['alpha', 'bravo']);
  });

  it('a config entry without a key gets tab-<index> based on its position', () => {
    const { tabs } = seedTabKeys([
      { id: 'a', cfg: { label: 'A' }, label: 'A' },
      { id: 'b', cfg: { label: 'B', key: 'bravo' }, label: 'B' },
      { id: 'c', cfg: { label: 'C' }, label: 'C' },
    ]);
    expect(tabs.map(t => t.key)).toEqual(['tab-0', 'bravo', 'tab-2']);
  });

  it('an index-based default that would collide with an explicit key skips to the next free tab-<n>', () => {
    const { tabs } = seedTabKeys([
      { id: 'a', cfg: { label: 'A' }, label: 'A' },
      { id: 'b', cfg: { label: 'B', key: 'tab-0' }, label: 'B' },
    ]);
    // Entry 0 wants tab-0 but tab-0 is reserved for entry 1's explicit key.
    expect(tabs.map(t => t.key)).toEqual(['tab-1', 'tab-0']);
    expect(new Set(tabs.map(t => t.key)).size).toBe(tabs.length);
  });

  it('keyCounter starts past the highest host-supplied tab-<n>', () => {
    // inputs.length is 2, but an explicit `tab-5` pushes the counter to 6.
    const { keyCounter } = seedTabKeys([
      { id: 'a', cfg: { label: 'A', key: 'tab-5' }, label: 'A' },
      { id: 'b', label: 'B' },
    ]);
    expect(keyCounter).toBe(6);
  });

  it('reports duplicate explicit keys and falls back to a generated key for the second occurrence', () => {
    const { tabs, duplicates } = seedTabKeys([
      { id: 'a', cfg: { label: 'A', key: 'alpha' }, label: 'A' },
      { id: 'b', cfg: { label: 'B', key: 'alpha' }, label: 'B' },
    ]);
    expect(tabs.map(t => t.key)).toEqual(['alpha', 'tab-1']);
    expect(duplicates).toEqual(['alpha']);
  });
});
