import { describe, it, expect } from 'vitest';
import { clampRatio, gridStyleFor, paneAreaFor, splitterAreaFor } from './layout';
import { SPLIT_RATIO_MIN, SPLIT_RATIO_MAX, SPLITTER_TRACK_PX } from './constants';
import type { Split } from './types';

const rowSplit: NonNullable<Split> = { other: 'B', side: 'after', direction: 'row', ratio: 0.4 };
const colSplit: NonNullable<Split> = { other: 'B', side: 'after', direction: 'column', ratio: 0.6 };

describe('clampRatio', () => {
  it('returns value unchanged when within bounds', () => {
    expect(clampRatio(0.5)).toBe(0.5);
  });

  it('clamps below SPLIT_RATIO_MIN', () => {
    expect(clampRatio(0.05)).toBe(SPLIT_RATIO_MIN);
  });

  it('clamps above SPLIT_RATIO_MAX', () => {
    expect(clampRatio(0.95)).toBe(SPLIT_RATIO_MAX);
  });

  it('preserves boundary values', () => {
    expect(clampRatio(SPLIT_RATIO_MIN)).toBe(SPLIT_RATIO_MIN);
    expect(clampRatio(SPLIT_RATIO_MAX)).toBe(SPLIT_RATIO_MAX);
  });
});

describe('gridStyleFor', () => {
  it('null split renders a single 1fr cell', () => {
    expect(gridStyleFor(null)).toEqual({ gridTemplateColumns: '1fr', gridTemplateRows: '1fr' });
  });

  it('row split sets templateColumns with the splitter track', () => {
    expect(gridStyleFor(rowSplit)).toEqual({
      gridTemplateColumns: `0.4fr ${SPLITTER_TRACK_PX}px 0.6fr`,
      gridTemplateRows: '1fr',
    });
  });

  it('column split sets templateRows with the splitter track', () => {
    expect(gridStyleFor(colSplit)).toEqual({
      gridTemplateColumns: '1fr',
      gridTemplateRows: `0.6fr ${SPLITTER_TRACK_PX}px 0.4fr`,
    });
  });
});

describe('paneAreaFor', () => {
  it('returns empty object when split is null', () => {
    expect(paneAreaFor('first', null)).toEqual({});
    expect(paneAreaFor('second', null)).toEqual({});
  });

  it('places first/second across columns in a row split', () => {
    expect(paneAreaFor('first', rowSplit)).toEqual({ gridColumn: '1 / 2', gridRow: '1 / 2' });
    expect(paneAreaFor('second', rowSplit)).toEqual({ gridColumn: '3 / 4', gridRow: '1 / 2' });
  });

  it('places first/second across rows in a column split', () => {
    expect(paneAreaFor('first', colSplit)).toEqual({ gridRow: '1 / 2', gridColumn: '1 / 2' });
    expect(paneAreaFor('second', colSplit)).toEqual({ gridRow: '3 / 4', gridColumn: '1 / 2' });
  });
});

describe('splitterAreaFor', () => {
  it('sits in the middle column for a row split', () => {
    expect(splitterAreaFor(rowSplit)).toEqual({ gridColumn: '2 / 3', gridRow: '1 / 2' });
  });

  it('sits in the middle row for a column split', () => {
    expect(splitterAreaFor(colSplit)).toEqual({ gridRow: '2 / 3', gridColumn: '1 / 2' });
  });
});
