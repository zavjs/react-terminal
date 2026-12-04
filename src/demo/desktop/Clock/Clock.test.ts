import { describe, it, expect } from 'vitest';
import { formatClock } from './Clock';

describe('formatClock', () => {
  it('formats PM hours with no leading zero', () => {
    expect(formatClock(new Date('2026-12-02T18:52:00'))).toBe('6:52 PM');
  });

  it('formats midnight as 12:00 AM', () => {
    expect(formatClock(new Date('2026-12-02T00:00:00'))).toBe('12:00 AM');
  });

  it('formats 12:05 AM correctly (hour 0, first hour of the day)', () => {
    expect(formatClock(new Date('2026-12-02T00:05:00'))).toBe('12:05 AM');
  });

  it('formats noon as 12:00 PM', () => {
    expect(formatClock(new Date('2026-12-02T12:00:00'))).toBe('12:00 PM');
  });

  it('pads minutes below 10 with a leading zero', () => {
    expect(formatClock(new Date('2026-12-02T09:05:00'))).toBe('9:05 AM');
  });
});
