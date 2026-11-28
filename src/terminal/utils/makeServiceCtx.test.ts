import { describe, it, expect, vi } from 'vitest';
import { makeServiceCtx } from './makeServiceCtx';

const makeOpts = (overrides: Partial<Parameters<typeof makeServiceCtx>[0]> = {}) => {
  const ac = new AbortController();
  const bus = { send: vi.fn(), on: vi.fn(() => vi.fn()) };
  return {
    ac,
    opts: {
      signal: ac.signal,
      bus,
      treeRef: { current: {} },
      ...overrides,
    },
  };
};

describe('makeServiceCtx: headless stdio', () => {
  it('prompt() always rejects — services have no stdin', async () => {
    const { opts } = makeOpts();
    const ctx = makeServiceCtx(opts);
    await expect(ctx.prompt()).rejects.toThrow('services have no stdin');
  });

  it('print() is a no-op', () => {
    const { opts } = makeOpts();
    const ctx = makeServiceCtx(opts);
    expect(() => ctx.print('anything')).not.toThrow();
  });

  it('printError() is a no-op', () => {
    const { opts } = makeOpts();
    const ctx = makeServiceCtx(opts);
    expect(() => ctx.printError('anything')).not.toThrow();
  });

  it('setPrompt / setEcho / setCompleter / onInterrupt are callable no-ops', () => {
    const { opts } = makeOpts();
    const ctx = makeServiceCtx(opts);
    expect(() => {
      ctx.setPrompt('label');
      ctx.setEcho(false);
      ctx.setCompleter(() => []);
      ctx.onInterrupt(() => {});
    }).not.toThrow();
  });
});

describe('makeServiceCtx: bus auto-cleanup', () => {
  it('removes all subscriptions when signal is aborted', () => {
    const unsub = vi.fn();
    const bus = { send: vi.fn(), on: vi.fn(() => unsub) };
    const { opts, ac } = makeOpts({ bus });
    const ctx = makeServiceCtx(opts);

    ctx.bus.on('shell:command', vi.fn());
    ctx.bus.on('irc:message', vi.fn());
    expect(unsub).not.toHaveBeenCalled();

    ac.abort();
    expect(unsub).toHaveBeenCalledTimes(2);
  });

  it('bus.send delegates to the underlying bus', () => {
    const bus = { send: vi.fn(), on: vi.fn(() => vi.fn()) };
    const { opts } = makeOpts({ bus });
    const ctx = makeServiceCtx(opts);

    ctx.bus.send('shell:command', { raw: 'ls' });
    expect(bus.send).toHaveBeenCalledWith('shell:command', { raw: 'ls' });
  });
});
