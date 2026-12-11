// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { startWatch, DEFAULT_SCRIPT, type WatchStep } from './watch';
import { createBus } from '../../terminal';
import type { TerminalHandle } from '../../terminal';
import type { HeistEvents } from './events';
import type { MissionProgress } from './mission';

const noopTarget: Pick<Window, 'addEventListener' | 'removeEventListener'> = {
  addEventListener: () => {},
  removeEventListener: () => {},
};

const makeHandle = (overrides: Partial<TerminalHandle> = {}): TerminalHandle => ({
  getLayout: vi.fn(() => ({ tabs: [], activeTab: '', split: null, narrow: false })),
  focusTab: vi.fn(() => true),
  newTab: vi.fn(() => ''),
  closeTab: vi.fn(() => true),
  split: vi.fn(() => true),
  swap: vi.fn(() => true),
  unsplit: vi.fn(() => true),
  setRatio: vi.fn(() => true),
  run: vi.fn(async () => ({ status: 'ready' as const })),
  ...overrides,
});

describe('startWatch', () => {
  it('runs steps in order and resolves when the script finishes', async () => {
    const calls: string[] = [];
    const handle = makeHandle({
      focusTab: vi.fn((key: string) => { calls.push(`focus:${key}`); return true; }),
      run: vi.fn(async (_key: string, command: string) => {
        calls.push(`run:${command}`);
        return { status: 'ready' as const };
      }),
    });
    const script: WatchStep[] = [
      { kind: 'focus', tab: 'shell' },
      { kind: 'wait', ms: 5 },
      { kind: 'type', command: 'pwd' },
    ];
    const watch = startWatch(handle, { script, globalTarget: noopTarget });
    await watch.done;
    expect(calls).toEqual(['focus:shell', 'run:pwd']);
  });

  it('routes typed commands to the shell tab with a per-char delay', async () => {
    const run = vi.fn(async () => ({ status: 'ready' as const }));
    const handle = makeHandle({ run });
    const script: WatchStep[] = [{ kind: 'type', command: 'ls' }];
    await startWatch(handle, { script, globalTarget: noopTarget, typedDelayMs: 25 }).done;
    expect(run).toHaveBeenCalledWith('shell', 'ls', { typed: { delay: 25 } });
  });

  it('cancel() stops the script mid-sequence', async () => {
    const run = vi.fn(async () => ({ status: "ready" as const }));
    const handle = makeHandle({ run });
    const script: WatchStep[] = [
      { kind: 'wait', ms: 1000 },
      { kind: 'type', command: 'ls' },
    ];
    const watch = startWatch(handle, { script, globalTarget: noopTarget });
    watch.cancel();
    await watch.done;
    expect(run).not.toHaveBeenCalled();
  });

  it('attaches global keydown/pointerdown listeners that cancel the replay', async () => {
    let keydownHandler: ((e: unknown) => void) | null = null;
    const target: Pick<Window, 'addEventListener' | 'removeEventListener'> = {
      addEventListener: (type: string, listener: EventListenerOrEventListenerObject) => {
        if (type === 'keydown') keydownHandler = listener as (e: unknown) => void;
      },
      removeEventListener: () => {},
    };
    const run = vi.fn(async () => ({ status: "ready" as const }));
    const handle = makeHandle({ run });
    const script: WatchStep[] = [
      { kind: 'wait', ms: 1000 },
      { kind: 'type', command: 'ls' },
    ];
    const watch = startWatch(handle, { script, globalTarget: target });
    // Let the deferred attachment fire.
    await new Promise(r => setTimeout(r, 5));
    expect(keydownHandler).not.toBeNull();
    keydownHandler!(null);
    await watch.done;
    expect(run).not.toHaveBeenCalled();
  });

  it('removes its global listeners after it finishes', async () => {
    const removed: string[] = [];
    const target: Pick<Window, 'addEventListener' | 'removeEventListener'> = {
      addEventListener: () => {},
      removeEventListener: (type: string) => { removed.push(type); },
    };
    await startWatch(makeHandle(), { script: [], globalTarget: target }).done;
    expect(removed).toEqual(expect.arrayContaining(['keydown', 'pointerdown']));
  });

  it('the default script drives the heist mission beats', () => {
    const typedCommands = DEFAULT_SCRIPT
      .filter((s): s is Extract<WatchStep, { kind: 'type' }> => s.kind === 'type')
      .map(s => s.command);
    expect(typedCommands).toEqual([
      'ls',
      'cat mission.txt',
      'transfer resume.md GH0ST',
    ]);
  });

  it('awaitProgress steps yield until mission:progress reaches the target', async () => {
    const bus = createBus<HeistEvents>();
    const order: string[] = [];
    const handle = makeHandle({
      run: vi.fn(async (_key: string, cmd: string) => {
        order.push(`run:${cmd}`);
        return { status: 'ready' as const };
      }),
    });
    const script: WatchStep[] = [
      { kind: 'awaitProgress', done: 1, timeoutMs: 500 },
      { kind: 'type', command: 'ls' },
    ];
    const watch = startWatch(handle, { script, globalTarget: noopTarget, bus });
    // No progress published yet — the typed command must not have fired.
    await new Promise(r => setTimeout(r, 10));
    expect(order).toEqual([]);
    const payload: MissionProgress = { done: 1, total: null, complete: false };
    bus.send('mission:progress', payload);
    await watch.done;
    expect(order).toEqual(['run:ls']);
  });

  it('awaitProgress resolves immediately when the bus has already surpassed the target', async () => {
    const bus = createBus<HeistEvents>();
    bus.send('mission:progress', { done: 2, total: 3, complete: false });
    const handle = makeHandle({ run: vi.fn(async () => ({ status: "ready" as const })) });
    const script: WatchStep[] = [
      { kind: 'awaitProgress', done: 1, timeoutMs: 5000 },
      { kind: 'type', command: 'ls' },
    ];
    // The subscription is wired inside startWatch, so the pre-emitted event
    // only matters if the orchestrator reaches awaitProgress before anything
    // else is published. Publish again right after start so `latestProgress`
    // is populated before the first awaitProgress tick.
    const watch = startWatch(handle, { script, globalTarget: noopTarget, bus });
    bus.send('mission:progress', { done: 2, total: 3, complete: false });
    await watch.done;
    expect(handle.run).toHaveBeenCalledWith('shell', 'ls', expect.objectContaining({ typed: { delay: expect.any(Number) } }));
  });

  it('awaitProgress resolves after its timeout even without a progress event', async () => {
    const bus = createBus<HeistEvents>();
    const started = Date.now();
    const handle = makeHandle({ run: vi.fn(async () => ({ status: "ready" as const })) });
    const script: WatchStep[] = [
      { kind: 'awaitProgress', done: 99, timeoutMs: 40 },
      { kind: 'type', command: 'ls' },
    ];
    await startWatch(handle, { script, globalTarget: noopTarget, bus }).done;
    expect(Date.now() - started).toBeGreaterThanOrEqual(30);
    expect(handle.run).toHaveBeenCalled();
  });

  it('awaitProgress without a bus falls through instantly', async () => {
    const handle = makeHandle({ run: vi.fn(async () => ({ status: "ready" as const })) });
    const script: WatchStep[] = [
      { kind: 'awaitProgress', done: 1, timeoutMs: 10000 },
      { kind: 'type', command: 'ls' },
    ];
    const started = Date.now();
    await startWatch(handle, { script, globalTarget: noopTarget }).done;
    expect(Date.now() - started).toBeLessThan(100);
    expect(handle.run).toHaveBeenCalled();
  });

  it('the default script gates every typed command on a progress tick', () => {
    const kinds = DEFAULT_SCRIPT.map(s => s.kind);
    // Each `type` step must be preceded (somewhere before it) by an
    // `awaitProgress`, so a slow narration never gets overwritten.
    let seenProgress = false;
    for (const kind of kinds) {
      if (kind === 'awaitProgress') seenProgress = true;
      if (kind === 'type') {
        expect(seenProgress).toBe(true);
        seenProgress = false;
      }
    }
  });
});
