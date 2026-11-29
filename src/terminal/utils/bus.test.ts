import { describe, it, expect, vi } from 'vitest';
import { createBus, scopeBus } from './bus';

describe('createBus', () => {
  it('delivers payloads to subscribed handlers', () => {
    const bus = createBus();
    const h = vi.fn();
    bus.on('x', h);
    bus.send('x', 42);
    expect(h).toHaveBeenCalledWith(42);
  });

  it('returns an unsubscribe from on()', () => {
    const bus = createBus();
    const h = vi.fn();
    const off = bus.on('x', h);
    off();
    bus.send('x', 1);
    expect(h).not.toHaveBeenCalled();
  });

  it('unsubscribing during dispatch does not skip siblings', () => {
    const bus = createBus();
    const h2 = vi.fn();
    let off1: () => void = () => {};
    const h1 = vi.fn(() => off1());
    off1 = bus.on('x', h1);
    bus.on('x', h2);
    bus.send('x');
    expect(h1).toHaveBeenCalledTimes(1);
    expect(h2).toHaveBeenCalledTimes(1);
  });

  it('a throwing handler does not stop sibling handlers or the sender', () => {
    const bus = createBus();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const h2 = vi.fn();
    bus.on('x', () => { throw new Error('boom'); });
    bus.on('x', h2);
    expect(() => bus.send('x')).not.toThrow();
    expect(h2).toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it('send with no subscribers is a no-op', () => {
    const bus = createBus();
    expect(() => bus.send('nope', 1)).not.toThrow();
  });
});

describe('scopeBus', () => {
  it('passes send through to the underlying bus', () => {
    const base = createBus();
    const h = vi.fn();
    base.on('x', h);
    const ac = new AbortController();
    const scoped = scopeBus(base, ac.signal);
    scoped.send('x', 1);
    expect(h).toHaveBeenCalledWith(1);
  });

  it('subscriptions made via scopeBus are removed on abort', () => {
    const base = createBus();
    const h = vi.fn();
    const ac = new AbortController();
    const scoped = scopeBus(base, ac.signal);
    scoped.on('x', h);
    base.send('x', 1);
    expect(h).toHaveBeenCalledTimes(1);
    ac.abort();
    base.send('x', 2);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('manual unsub also works', () => {
    const base = createBus();
    const h = vi.fn();
    const ac = new AbortController();
    const scoped = scopeBus(base, ac.signal);
    const off = scoped.on('x', h);
    off();
    base.send('x');
    expect(h).not.toHaveBeenCalled();
  });
});
