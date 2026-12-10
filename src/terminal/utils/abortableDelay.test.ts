import { describe, it, expect } from 'vitest';
import { abortableDelay } from './abortableDelay';

describe('abortableDelay', () => {
  it('resolves after the given delay', async () => {
    const ac = new AbortController();
    const started = Date.now();
    await abortableDelay(30, ac.signal);
    const elapsed = Date.now() - started;
    expect(elapsed).toBeGreaterThanOrEqual(25);
  });

  it('resolves immediately when the signal is already aborted', async () => {
    const ac = new AbortController();
    ac.abort();
    const started = Date.now();
    await abortableDelay(1000, ac.signal);
    expect(Date.now() - started).toBeLessThan(20);
  });

  it('resolves early when the signal aborts mid-wait', async () => {
    const ac = new AbortController();
    const started = Date.now();
    const p = abortableDelay(1000, ac.signal);
    setTimeout(() => ac.abort(), 20);
    await p;
    expect(Date.now() - started).toBeLessThan(200);
  });

  it('never rejects, even on abort', async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(abortableDelay(50, ac.signal)).resolves.toBeUndefined();
  });
});
