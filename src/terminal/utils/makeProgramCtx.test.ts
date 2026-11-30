import { describe, it, expect, vi } from 'vitest';
import { makeProgramCtx } from './makeProgramCtx';

const makeOpts = (overrides: Partial<Parameters<typeof makeProgramCtx>[0]> = {}) => {
  const ac = new AbortController();
  const promptResolverRef = { current: null as ((v: string) => void) | null };
  const inputQueueRef = { current: [] as string[] };
  const treeRef = { current: {} };
  const bus = {
    send: vi.fn(),
    on: vi.fn(() => vi.fn()),
  };
  return {
    ac,
    promptResolverRef,
    inputQueueRef,
    opts: {
      argv: [],
      signal: ac.signal,
      appendLog: vi.fn(),
      writeOutput: vi.fn(),
      promptResolverRef,
      inputQueueRef,
      treeRef,
      bus,
      setProgramPrompt: vi.fn(),
      setEchoEnabled: vi.fn(),
      setProgramCompleter: vi.fn(),
      setInterruptHandler: vi.fn(),
      setTabTitle: vi.fn(),
      requestExit: vi.fn(),
      ...overrides,
    },
  };
};

describe('makeProgramCtx: input queue', () => {
  it('drains a queued line instead of waiting for a resolver', async () => {
    const { opts, inputQueueRef } = makeOpts();
    inputQueueRef.current = ['hello'];
    const ctx = makeProgramCtx(opts);
    const result = await ctx.prompt();
    expect(result).toBe('hello');
    expect(inputQueueRef.current).toHaveLength(0);
  });

  it('drains queue in FIFO order across multiple prompt calls', async () => {
    const { opts, inputQueueRef } = makeOpts();
    inputQueueRef.current = ['first', 'second'];
    const ctx = makeProgramCtx(opts);
    expect(await ctx.prompt()).toBe('first');
    expect(await ctx.prompt()).toBe('second');
  });

  it('rejects immediately if signal is already aborted', async () => {
    const { opts, ac } = makeOpts();
    ac.abort();
    const ctx = makeProgramCtx(opts);
    await expect(ctx.prompt()).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('makeProgramCtx: bus auto-cleanup', () => {
  it('removes all subscriptions when signal is aborted', () => {
    const unsub = vi.fn();
    const bus = { send: vi.fn(), on: vi.fn(() => unsub) };
    const { opts, ac } = makeOpts({ bus });
    const ctx = makeProgramCtx(opts);

    ctx.bus.on('test', vi.fn());
    ctx.bus.on('test', vi.fn());
    expect(unsub).not.toHaveBeenCalled();

    ac.abort();
    expect(unsub).toHaveBeenCalledTimes(2);
  });

  it('returned unsub function still works for manual cleanup', () => {
    const unsub = vi.fn();
    const bus = { send: vi.fn(), on: vi.fn(() => unsub) };
    const { opts } = makeOpts({ bus });
    const ctx = makeProgramCtx(opts);

    const off = ctx.bus.on('test', vi.fn());
    off();
    expect(unsub).toHaveBeenCalledTimes(1);
  });
});
