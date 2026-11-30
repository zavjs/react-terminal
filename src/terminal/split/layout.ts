import type { CSSProperties } from 'react';
import type { Split } from './types';
import { SPLIT_RATIO_MIN, SPLIT_RATIO_MAX, SPLITTER_TRACK_PX } from './constants';

export const clampRatio = (value: number) =>
  Math.min(SPLIT_RATIO_MAX, Math.max(SPLIT_RATIO_MIN, value));

export const gridStyleFor = (split: Split): CSSProperties => {
  if (!split) return { gridTemplateColumns: '1fr', gridTemplateRows: '1fr' };
  const firstShare = split.ratio;
  const secondShare = 1 - split.ratio;
  const tracks = `${firstShare}fr ${SPLITTER_TRACK_PX}px ${secondShare}fr`;
  return split.direction === 'row'
    ? { gridTemplateColumns: tracks, gridTemplateRows: '1fr' }
    : { gridTemplateColumns: '1fr', gridTemplateRows: tracks };
};

export const paneAreaFor = (slot: 'first' | 'second', split: Split): CSSProperties => {
  if (!split) return {};
  const trackStart = slot === 'first' ? '1 / 2' : '3 / 4';
  return split.direction === 'row'
    ? { gridColumn: trackStart, gridRow: '1 / 2' }
    : { gridRow: trackStart, gridColumn: '1 / 2' };
};

export const splitterAreaFor = (split: NonNullable<Split>): CSSProperties =>
  split.direction === 'row'
    ? { gridColumn: '2 / 3', gridRow: '1 / 2' }
    : { gridRow: '2 / 3', gridColumn: '1 / 2' };
