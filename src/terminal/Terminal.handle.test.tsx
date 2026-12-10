// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { createRef } from 'react';
import { render, act, fireEvent } from '@testing-library/react';
import Terminal, { createBus } from './index';
import type { TerminalHandle } from './types';
import type { TerminalLayout } from './hooks/layoutSnapshot';
import type { Program, ShellCommandEvent } from './types';

const flush = (ms = 20) =>
  act(async () => { await new Promise(r => setTimeout(r, ms)); });

const setupTwoTabs = () => {
  const ref = createRef<TerminalHandle>();
  const changes: TerminalLayout[] = [];
  const utils = render(
    <Terminal
      ref={ref}
      tabs={[
        { label: 'A', key: 'alpha' },
        { label: 'B', key: 'bravo' },
      ]}
      onLayoutChange={(l) => changes.push(l)}
    />
  );
  return { ref, changes, ...utils };
};

describe('TerminalHandle: getLayout', () => {
  it('matches the most recent snapshot passed to onLayoutChange', async () => {
    const { ref, changes } = setupTwoTabs();
    await flush();
    const latest = changes[changes.length - 1];
    expect(ref.current!.getLayout()).toBe(latest);
  });
});

describe('TerminalHandle: focusTab', () => {
  it('focuses by public key and returns true', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    let changed = false;
    act(() => { changed = ref.current!.focusTab('bravo'); });
    expect(changed).toBe(true);
    expect(ref.current!.getLayout().activeTab).toBe('bravo');
  });

  it('returns false for an unknown key', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    expect(ref.current!.focusTab('ghost')).toBe(false);
  });

  it('returns false when focusing the already-active tab', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    expect(ref.current!.focusTab('alpha')).toBe(false);
  });
});

describe('TerminalHandle: newTab', () => {
  it('opens and focuses a new tab, returning its generated key', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    let key = '';
    act(() => { key = ref.current!.newTab(); });
    expect(key).toBe('tab-2');
    const layout = ref.current!.getLayout();
    expect(layout.activeTab).toBe('tab-2');
    expect(layout.tabs.map(t => t.key)).toEqual(['alpha', 'bravo', 'tab-2']);
  });

  it('accepts a custom label', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    let key = '';
    act(() => { key = ref.current!.newTab({ label: 'Scratch' }); });
    const t = ref.current!.getLayout().tabs.find(x => x.key === key)!;
    expect(t.label).toBe('Scratch');
  });

  it('runs the program in the new tab', async () => {
    let ran = 0;
    const prog: Program = {
      name: 'tally',
      async run(ctx) {
        ran++;
        while (!ctx.signal.aborted) await ctx.prompt();
      },
    };
    const { ref } = setupTwoTabs();
    await flush();
    act(() => { ref.current!.newTab({ label: 'tally', program: prog }); });
    await flush();
    expect(ran).toBe(1);
  });
});

describe('TerminalHandle: closeTab', () => {
  it('closes by public key and returns true', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    let changed = false;
    act(() => { changed = ref.current!.closeTab('bravo'); });
    expect(changed).toBe(true);
    expect(ref.current!.getLayout().tabs.map(t => t.key)).toEqual(['alpha']);
  });

  it('returns false for an unknown key', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    expect(ref.current!.closeTab('ghost')).toBe(false);
  });

  it('returns false when only one tab remains', async () => {
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} tabs={[{ label: 'A', key: 'alpha' }]} />);
    await flush();
    expect(ref.current!.closeTab('alpha')).toBe(false);
  });
});

describe('TerminalHandle: split / swap / unsplit / setRatio', () => {
  it('split("row") creates a row split with the next tab and returns true', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    let changed = false;
    act(() => { changed = ref.current!.split('row'); });
    expect(changed).toBe(true);
    const layout = ref.current!.getLayout();
    expect(layout.split).toEqual({ direction: 'row', first: 'alpha', second: 'bravo', ratio: 0.5 });
  });

  it('split with explicit `with` uses that tab as second', async () => {
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        tabs={[{ label: 'A', key: 'a' }, { label: 'B', key: 'b' }, { label: 'C', key: 'c' }]}
      />
    );
    await flush();
    act(() => { ref.current!.split('column', { with: 'c' }); });
    const s = ref.current!.getLayout().split!;
    expect(s.direction).toBe('column');
    expect(s.first).toBe('a');
    expect(s.second).toBe('c');
  });

  it('split with unknown `with` returns false', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    expect(ref.current!.split('row', { with: 'ghost' })).toBe(false);
  });

  it('swap/unsplit return false when not split', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    expect(ref.current!.swap()).toBe(false);
    expect(ref.current!.unsplit()).toBe(false);
  });

  it('swap exchanges the two panes', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    act(() => { ref.current!.split('row'); });
    act(() => { ref.current!.swap(); });
    const s = ref.current!.getLayout().split!;
    expect(s.first).toBe('bravo');
    expect(s.second).toBe('alpha');
  });

  it('unsplit returns to a single pane keeping the active tab', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    act(() => { ref.current!.split('row'); });
    act(() => { ref.current!.unsplit(); });
    expect(ref.current!.getLayout().split).toBeNull();
  });

  it('setRatio clamps and updates the split ratio', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    act(() => { ref.current!.split('row'); });
    let changed = false;
    act(() => { changed = ref.current!.setRatio(0.3); });
    expect(changed).toBe(true);
    expect(ref.current!.getLayout().split!.ratio).toBe(0.3);
    // Same ratio = no-op
    expect(ref.current!.setRatio(0.3)).toBe(false);
  });

  it('setRatio returns false when there is no split', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    expect(ref.current!.setRatio(0.3)).toBe(false);
  });
});

describe('TerminalHandle: tabs={false}', () => {
  it('every layout command returns false and getLayout reports one tab', async () => {
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} tabs={false} />);
    await flush();
    expect(ref.current!.getLayout().tabs).toHaveLength(1);
    expect(ref.current!.focusTab('tab-0')).toBe(false);
    expect(ref.current!.newTab()).toBe('');
    expect(ref.current!.closeTab('tab-0')).toBe(false);
    expect(ref.current!.split('row')).toBe(false);
    expect(ref.current!.swap()).toBe(false);
    expect(ref.current!.unsplit()).toBe(false);
    expect(ref.current!.setRatio(0.5)).toBe(false);
  });
});

describe('TerminalHandle: run', () => {
  const findInput = (container: HTMLElement): HTMLElement => {
    const el = container.querySelector('[contenteditable]');
    if (!el) throw new Error('input element not found');
    return el as HTMLElement;
  };

  it('instant run submits a shell command and fires onCommand', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        onCommand={(cmd) => seen.push(cmd)}
      />
    );
    await flush();
    await act(async () => { await ref.current!.run('pwd'); });
    expect(seen).toEqual(['pwd']);
  });

  it('typed run grows the input text and resolves after submit', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    const { container } = render(
      <Terminal ref={ref} onCommand={(cmd) => seen.push(cmd)} />
    );
    await flush();
    const input = findInput(container);
    let p: Promise<void>;
    act(() => { p = ref.current!.run('pwd', { typed: 5 }); });
    // Give the first char a chance to land.
    await act(async () => { await new Promise(r => setTimeout(r, 2)); });
    expect(input.textContent?.length ?? 0).toBeGreaterThan(0);
    expect(input.textContent?.length ?? 0).toBeLessThan('pwd'.length + 1);
    // Let the rest of the run complete.
    await act(async () => { await p!; });
    expect(seen).toEqual(['pwd']);
    // The input is cleared after submit.
    expect(input.textContent ?? '').toBe('');
  });

  it('keydown during a typed run cancels and keeps already-typed chars', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    const { container } = render(
      <Terminal ref={ref} onCommand={(cmd) => seen.push(cmd)} />
    );
    await flush();
    const input = findInput(container);
    let p: Promise<void>;
    // Slow enough that we can interrupt before the last char lands.
    act(() => { p = ref.current!.run('echo hello world', { typed: 50 }); });
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    const partial = input.textContent ?? '';
    expect(partial.length).toBeGreaterThan(0);
    expect(partial.length).toBeLessThan('echo hello world'.length);
    act(() => { fireEvent.keyDown(input, { key: 'x' }); });
    await act(async () => { await p!; });
    // No submit happened.
    expect(seen).toEqual([]);
    // Partial text is still in the input for the user to finish editing.
    expect(input.textContent ?? '').toBe(partial);
  });

  it('pointer-down on the pane cancels an in-flight typed run', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    const { container } = render(
      <Terminal ref={ref} onCommand={(cmd) => seen.push(cmd)} />
    );
    await flush();
    const input = findInput(container);
    let p: Promise<void>;
    act(() => { p = ref.current!.run('ls', { typed: 50 }); });
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    // Fire pointerdown on the scrollable pane container (the input's grandparent).
    const pane = input.closest('div[class]')!.parentElement!.parentElement!;
    act(() => { fireEvent.pointerDown(pane); });
    await act(async () => { await p!; });
    expect(seen).toEqual([]);
  });

  it('typed:true uses the default per-char delay', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} onCommand={(cmd) => seen.push(cmd)} />);
    await flush();
    const started = Date.now();
    await act(async () => { await ref.current!.run('abc', { typed: true }); });
    const elapsed = Date.now() - started;
    // Default is 40ms/char × 3 chars = 120ms. Allow jitter on slow CI.
    expect(elapsed).toBeGreaterThan(80);
    expect(seen).toEqual(['abc']);
  });

  it('tab option routes to the named tab even when it is not active', async () => {
    const received: string[] = [];
    const prog: Program = {
      name: 'listen',
      async run(ctx) {
        while (!ctx.signal.aborted) {
          const line = await ctx.prompt();
          received.push(line);
        }
      },
    };
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        tabs={[
          { label: 'A', key: 'alpha' },
          { label: 'B', key: 'bravo', program: prog },
        ]}
      />
    );
    await flush();
    // Alpha stays active; the typed input lands in bravo anyway.
    expect(ref.current!.getLayout().activeTab).toBe('alpha');
    await act(async () => { await ref.current!.run('hi', { tab: 'bravo' }); });
    expect(received).toEqual(['hi']);
  });

  it('routes to the program when stdin is owned', async () => {
    const received: string[] = [];
    const prog: Program = {
      name: 'echoer',
      async run(ctx) {
        while (!ctx.signal.aborted) {
          const line = await ctx.prompt();
          received.push(line);
        }
      },
    };
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        tabs={[{ label: 'P', key: 'prog', program: prog }]}
      />
    );
    await flush();
    await act(async () => { await ref.current!.run('one two', { tab: 'prog' }); });
    expect(received).toEqual(['one two']);
  });

  it('resolves without error when the target tab is unknown', async () => {
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        tabs={[{ label: 'A', key: 'alpha' }]}
      />
    );
    await flush();
    await expect(ref.current!.run('pwd', { tab: 'ghost' })).resolves.toBeUndefined();
  });

  it('typed: false submits instantly, like omitting the option', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} onCommand={(cmd) => seen.push(cmd)} />);
    await flush();
    const started = Date.now();
    await act(async () => { await ref.current!.run('pwd', { typed: false }); });
    expect(Date.now() - started).toBeLessThan(40);
    expect(seen).toEqual(['pwd']);
  });

  it('is a no-op when the pane input is locked', async () => {
    const seen: string[] = [];
    // A first-tab program that resolves immediately locks the pane with
    // `[Process completed]`, which is the only path into `inputLocked`.
    const quit: Program = {
      name: 'quit',
      async run() { /* resolve immediately */ },
    };
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        tabs={[{ label: 'P', key: 'p', program: quit }]}
        onCommand={(cmd) => seen.push(cmd)}
      />
    );
    await flush();
    await act(async () => { await ref.current!.run('pwd', { tab: 'p' }); });
    expect(seen).toEqual([]);
  });

  it('starting a new run aborts the previous one', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} onCommand={(cmd) => seen.push(cmd)} />);
    await flush();
    let first: Promise<void>;
    act(() => { first = ref.current!.run('first-command', { typed: 50 }); });
    // Let a couple of characters land, then start a second run that overtakes it.
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    await act(async () => { await ref.current!.run('pwd'); });
    await act(async () => { await first!; });
    // Only the second (instant) run produced a submission.
    expect(seen).toEqual(['pwd']);
  });

  it('can run again after a cancelled replay', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    const { container } = render(
      <Terminal ref={ref} onCommand={(cmd) => seen.push(cmd)} />
    );
    await flush();
    const input = container.querySelector('[contenteditable]') as HTMLElement;
    let first: Promise<void>;
    act(() => { first = ref.current!.run('ls', { typed: 50 }); });
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    act(() => { fireEvent.keyDown(input, { key: 'x' }); });
    await act(async () => { await first!; });
    expect(seen).toEqual([]);
    // Clear the input so the follow-up run isn't preceded by junk text.
    input.textContent = '';
    await act(async () => { await ref.current!.run('pwd'); });
    expect(seen).toEqual(['pwd']);
  });

  it('emits shell:command on the bus for programmatic submissions', async () => {
    const bus = createBus<{ 'shell:command': ShellCommandEvent }>();
    const events: ShellCommandEvent[] = [];
    bus.on('shell:command', (ev) => { if (ev) events.push(ev); });
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} bus={bus} />);
    await flush();
    await act(async () => { await ref.current!.run('pwd'); });
    expect(events).toHaveLength(1);
    expect(events[0].command).toBe('pwd');
    expect(events[0].ok).toBe(true);
  });

  it('with tabs={false}, an explicit tab arg is ignored and the sole pane runs', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} tabs={false} onCommand={(cmd) => seen.push(cmd)} />);
    await flush();
    await act(async () => { await ref.current!.run('pwd', { tab: 'does-not-exist' }); });
    expect(seen).toEqual(['pwd']);
  });
});

describe('TerminalHandle: no remount through layout commands', () => {
  it('program started in a tab keeps running across split/swap/unsplit', async () => {
    let runs = 0;
    const prog: Program = {
      name: 'blocker',
      async run(ctx) {
        runs++;
        while (!ctx.signal.aborted) await ctx.prompt();
      },
    };
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        tabs={[{ label: 'sh', key: 'sh' }, { label: 'srv', key: 'srv', program: prog }]}
      />
    );
    await flush();
    expect(runs).toBe(1);
    act(() => { ref.current!.split('row'); });
    await flush();
    act(() => { ref.current!.swap(); });
    await flush();
    act(() => { ref.current!.unsplit(); });
    await flush();
    expect(runs).toBe(1);
  });
});
