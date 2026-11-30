import { describe, it, expect } from 'vitest';
import { computeDropZone } from './dropZone';

const rectAt = (left: number, width: number): DOMRect =>
  ({ left, right: left + width, width, top: 0, bottom: 100, height: 100, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;

describe('computeDropZone', () => {
  const rect = rectAt(0, 1000);

  it('returns null when x is left of the rect', () => {
    expect(computeDropZone(-1, rect)).toBeNull();
  });

  it('returns null when x is right of the rect', () => {
    expect(computeDropZone(1001, rect)).toBeNull();
  });

  it('returns null for zero-width rect', () => {
    expect(computeDropZone(0, rectAt(0, 0))).toBeNull();
  });

  it('left for pointer near the left edge', () => {
    expect(computeDropZone(50, rect)).toBe('left');
  });

  it('right for pointer near the right edge', () => {
    expect(computeDropZone(950, rect)).toBe('right');
  });

  it('center for pointer at the midpoint', () => {
    expect(computeDropZone(500, rect)).toBe('center');
  });

  it('center at the inner edge of the band (±15%)', () => {
    expect(computeDropZone(355, rect)).toBe('center');
    expect(computeDropZone(645, rect)).toBe('center');
  });

  it('left/right just outside the band', () => {
    expect(computeDropZone(340, rect)).toBe('left');
    expect(computeDropZone(660, rect)).toBe('right');
  });

  it('respects rect.left offset', () => {
    const offset = rectAt(200, 400);
    // Center band for this rect: 400 ± 60 → [340, 460].
    expect(computeDropZone(300, offset)).toBe('left');
    expect(computeDropZone(400, offset)).toBe('center');
    expect(computeDropZone(550, offset)).toBe('right');
  });
});
