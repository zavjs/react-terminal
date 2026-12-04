import { describe, it, expect } from 'vitest';
import { progressOf } from '../../heist/mission';
import type { MissionGoal } from '../../heist/mission';
import { visualOf } from './MissionStatus';

const goals = (): MissionGoal[] => [
  { label: 'ls',       done: false, visible: true  },
  { label: 'cat',      done: false, visible: true  },
  { label: 'transfer', done: false, visible: false },
];

describe('progressOf', () => {
  it('initial state: nothing done, total hidden', () => {
    expect(progressOf(goals())).toEqual({ done: 0, total: null, complete: false });
  });

  it('one done, total still hidden while last goal is invisible', () => {
    const g = goals();
    g[0].done = true;
    expect(progressOf(g)).toEqual({ done: 1, total: null, complete: false });
  });

  it('total becomes known once the last goal becomes visible', () => {
    const g = goals();
    g[0].done = true;
    g[1].done = true;
    g[2].visible = true;
    expect(progressOf(g)).toEqual({ done: 2, total: 3, complete: false });
  });

  it('skipped goals count as done', () => {
    const g = goals();
    g[0].skipped = true;
    g[1].done = true;
    g[2].visible = true;
    expect(progressOf(g)).toEqual({ done: 2, total: 3, complete: false });
  });

  it('all done → complete true', () => {
    const g = goals().map(x => ({ ...x, done: true, visible: true }));
    expect(progressOf(g)).toEqual({ done: 3, total: 3, complete: true });
  });
});

describe('visualOf', () => {
  it('null → not-started with just "Mission"', () => {
    expect(visualOf(null)).toEqual({ state: 'not-started', label: 'Mission', aria: 'Mission not started' });
  });

  it('done 0, not complete → not-started', () => {
    expect(visualOf({ done: 0, total: null, complete: false }).state).toBe('not-started');
  });

  it('done 1, total null → in-progress "Mission 1/?"', () => {
    const v = visualOf({ done: 1, total: null, complete: false });
    expect(v.state).toBe('in-progress');
    expect(v.label).toBe('Mission 1/?');
  });

  it('done 2, total 3 → "Mission 2/3"', () => {
    expect(visualOf({ done: 2, total: 3, complete: false }).label).toBe('Mission 2/3');
  });

  it('complete → "Mission" with complete state', () => {
    const v = visualOf({ done: 3, total: 3, complete: true });
    expect(v.state).toBe('complete');
    expect(v.label).toBe('Mission');
  });

  it('label is present in every state (always legible)', () => {
    const states = [
      visualOf(null),
      visualOf({ done: 0, total: null, complete: false }),
      visualOf({ done: 1, total: null, complete: false }),
      visualOf({ done: 2, total: 3, complete: false }),
      visualOf({ done: 3, total: 3, complete: true }),
    ];
    states.forEach(v => expect(v.label.startsWith('Mission')).toBe(true));
  });
});
