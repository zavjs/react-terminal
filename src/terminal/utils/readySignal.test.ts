import { describe, it, expect } from 'vitest';
import { createReadySignal } from './readySignal';

describe('createReadySignal', () => {
  it('one notify resolves every current waiter', async () => {
    const rs = createReadySignal();
    const ac1 = new AbortController();
    const ac2 = new AbortController();
    const p1 = rs.wait(ac1.signal);
    const p2 = rs.wait(ac2.signal);
    rs.notify();
    expect(await p1).toBe(true);
    expect(await p2).toBe(true);
  });

  it('a waiter registered after a notify waits for the next notify', async () => {
    const rs = createReadySignal();
    rs.notify();
    const p = rs.wait(new AbortController().signal);
    let settled = false;
    p.then(() => { settled = true; });
    await new Promise(r => setTimeout(r, 10));
    expect(settled).toBe(false);
    rs.notify();
    expect(await p).toBe(true);
  });

  it('abort resolves false and a later notify does not change the result', async () => {
    const rs = createReadySignal();
    const ac = new AbortController();
    const p = rs.wait(ac.signal);
    ac.abort();
    expect(await p).toBe(false);
    // notify() with an aborted (already-removed) waiter must not throw;
    // a fresh waiter still sees the next notify normally.
    rs.notify();
    const p2 = rs.wait(new AbortController().signal);
    rs.notify();
    expect(await p2).toBe(true);
  });

  it('a signal already aborted resolves false immediately', async () => {
    const rs = createReadySignal();
    const ac = new AbortController();
    ac.abort();
    const started = Date.now();
    const v = await rs.wait(ac.signal);
    expect(v).toBe(false);
    expect(Date.now() - started).toBeLessThan(10);
    // No registration happened, so a notify afterwards has nothing to do.
    rs.notify();
  });

  it('a notify followed by a synchronous abort still resolves true', async () => {
    // If a program calls ctx.prompt() and a sync bus handler then aborts
    // the run's signal, the notify fired first — the result must be ready,
    // not aborted.
    const rs = createReadySignal();
    const ac = new AbortController();
    const p = rs.wait(ac.signal);
    rs.notify();
    ac.abort();
    expect(await p).toBe(true);
  });

  it('removes the abort listener once a waiter resolves through notify', async () => {
    const rs = createReadySignal();
    const ac = new AbortController();
    let removedAborts = 0;
    const originalRemove = ac.signal.removeEventListener.bind(ac.signal);
    ac.signal.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions) => {
      if (type === 'abort') removedAborts++;
      return originalRemove(type, listener, options);
    }) as typeof ac.signal.removeEventListener;
    const p = rs.wait(ac.signal);
    rs.notify();
    expect(await p).toBe(true);
    expect(removedAborts).toBeGreaterThanOrEqual(1);
  });
});
