// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { startWatch, DEFAULT_SCRIPT, type WatchStep } from './watch';
import type { TerminalHandle } from '../../terminal';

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
  run: vi.fn(async () => {}),
  ...overrides,
});

describe('startWatch', () => {
  it('runs steps in order and resolves when the script finishes', async () => {
    const calls: string[] = [];
    const handle = makeHandle({
      focusTab: vi.fn((key: string) => { calls.push(`focus:${key}`); return true; }),
      run: vi.fn(async (command: string) => { calls.push(`run:${command}`); }),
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
    const run = vi.fn(async () => {});
    const handle = makeHandle({ run });
    const script: WatchStep[] = [{ kind: 'type', command: 'ls' }];
    await startWatch(handle, { script, globalTarget: noopTarget, typedDelayMs: 25 }).done;
    expect(run).toHaveBeenCalledWith('ls', { typed: 25, tab: 'shell' });
  });

  it('cancel() stops the script mid-sequence', async () => {
    const run = vi.fn(async () => {});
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
    const run = vi.fn(async () => {});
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
});
