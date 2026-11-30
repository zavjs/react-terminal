import { describe, it, expect } from 'vitest';
import { computeDropZone } from './dropZone';

const rect = (left: number, top: number, width: number, height: number): DOMRect => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
  width,
  height,
  x: left,
  y: top,
  toJSON: () => ({}),
}) as DOMRect;

describe('computeDropZone', () => {
  const r = rect(0, 0, 1000, 1000);

  it('returns null outside the rect', () => {
    expect(computeDropZone(-1, 500, r)).toBeNull();
    expect(computeDropZone(1001, 500, r)).toBeNull();
    expect(computeDropZone(500, -1, r)).toBeNull();
    expect(computeDropZone(500, 1001, r)).toBeNull();
  });

  it('returns null for zero-area rect', () => {
    expect(computeDropZone(0, 0, rect(0, 0, 0, 0))).toBeNull();
  });

  it('center at the midpoint', () => {
    expect(computeDropZone(500, 500, r)).toBe('center');
  });

  it('center region extends to ~30% from each edge', () => {
    expect(computeDropZone(300, 500, r)).toBe('center');
    expect(computeDropZone(700, 500, r)).toBe('center');
    expect(computeDropZone(500, 300, r)).toBe('center');
    expect(computeDropZone(500, 700, r)).toBe('center');
  });

  it('each edge resolves to its named zone', () => {
    expect(computeDropZone(50, 500, r)).toBe('left');
    expect(computeDropZone(950, 500, r)).toBe('right');
    expect(computeDropZone(500, 50, r)).toBe('top');
    expect(computeDropZone(500, 950, r)).toBe('bottom');
  });

  it('corners resolve by nearest edge — horizontal wins ties', () => {
    // Exact corner → distLeft == distTop == 0.05; left wins by order.
    expect(computeDropZone(50, 50, r)).toBe('left');
    expect(computeDropZone(950, 950, r)).toBe('right');
    // Off-diagonal: closer to vertical axis → top/bottom.
    expect(computeDropZone(400, 50, r)).toBe('top');
    expect(computeDropZone(400, 950, r)).toBe('bottom');
  });

  it('just outside the center band flips to the nearest edge', () => {
    // Just left of center band (x=0.299, y=0.5) → left edge nearest.
    expect(computeDropZone(299, 500, r)).toBe('left');
    // Just above the center band (x=0.5, y=0.299) → top edge nearest.
    expect(computeDropZone(500, 299, r)).toBe('top');
  });

  it('respects rect offset', () => {
    const offset = rect(200, 100, 400, 200);
    // Middle of the offset rect.
    expect(computeDropZone(400, 200, offset)).toBe('center');
    // Near its left edge.
    expect(computeDropZone(220, 200, offset)).toBe('left');
    // Near its bottom edge (inside the rect).
    expect(computeDropZone(400, 290, offset)).toBe('bottom');
  });
});
