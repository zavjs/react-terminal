// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React, { createRef } from 'react';
import { render, act, fireEvent } from '@testing-library/react';
import Terminal, { createBus } from './index';
import type { TerminalHandle, Tree } from './types';
import type { TerminalLayout } from './hooks/layoutSnapshot';
import type { Command, Program, ShellCommandEvent } from './types';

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

  it('accepts an explicit key when it has not been issued yet', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    let key = '';
    act(() => { key = ref.current!.newTab({ key: 'scratch' }); });
    expect(key).toBe('scratch');
    expect(ref.current!.getLayout().tabs.map(t => t.key)).toEqual(['alpha', 'bravo', 'scratch']);
  });

  it('ignores a requested key that is already live and falls back to generated', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const { ref } = setupTwoTabs();
      await flush();
      let key = '';
      act(() => { key = ref.current!.newTab({ key: 'alpha' }); });
      expect(key).not.toBe('alpha');
      expect(key).toMatch(/^tab-/);
    } finally {
      warn.mockRestore();
    }
  });

  it('ignores a requested key that was closed (never reuses)', async () => {
    const { ref } = setupTwoTabs();
    await flush();
    act(() => { ref.current!.closeTab('bravo'); });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      let key = '';
      act(() => { key = ref.current!.newTab({ key: 'bravo' }); });
      expect(key).not.toBe('bravo');
      expect(key).toMatch(/^tab-/);
    } finally {
      warn.mockRestore();
    }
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
  /** Default key seeded for the single-pane (`tabs={false}`) Terminal. */
  const DEFAULT_KEY = 'tab-0';

  const findInput = (container: HTMLElement): HTMLElement => {
    const el = container.querySelector('[contenteditable]');
    if (!el) throw new Error('input element not found');
    return el as HTMLElement;
  };

  it('instant run submits a shell command and returns ready', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} onCommand={(cmd) => seen.push(cmd)} />);
    await flush();
    let result;
    await act(async () => { result = await ref.current!.run(DEFAULT_KEY, 'pwd'); });
    expect(seen).toEqual(['pwd']);
    expect(result).toEqual({ status: 'ready' });
  });

  it('refuses with unknown-tab when the key does not match any tab', async () => {
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} tabs={[{ label: 'A', key: 'alpha' }]} />);
    await flush();
    const result = await ref.current!.run('ghost', 'pwd');
    expect(result).toEqual({ status: 'refused', reason: 'unknown-tab' });
  });

  it('refuses with multiline when the line contains a newline', async () => {
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} />);
    await flush();
    const r1 = await ref.current!.run(DEFAULT_KEY, 'ls\ncat');
    const r2 = await ref.current!.run(DEFAULT_KEY, 'ls\r\ncat');
    expect(r1).toEqual({ status: 'refused', reason: 'multiline' });
    expect(r2).toEqual({ status: 'refused', reason: 'multiline' });
  });

  it('refuses with locked when the pane input is locked', async () => {
    const seen: string[] = [];
    const quit: Program = { name: 'quit', async run() { /* immediate */ } };
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        tabs={[{ label: 'P', key: 'p', program: quit }]}
        onCommand={(cmd) => seen.push(cmd)}
      />
    );
    await flush();
    const result = await ref.current!.run('p', 'pwd');
    expect(result).toEqual({ status: 'refused', reason: 'locked' });
    expect(seen).toEqual([]);
  });

  it('typed run grows the input text then clears on submit', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    const { container } = render(
      <Terminal ref={ref} onCommand={(cmd) => seen.push(cmd)} />
    );
    await flush();
    const input = findInput(container);
    let p: Promise<unknown>;
    act(() => { p = ref.current!.run(DEFAULT_KEY, 'pwd', { typed: { delay: 5 } }); });
    await act(async () => { await new Promise(r => setTimeout(r, 2)); });
    expect(input.textContent?.length ?? 0).toBeGreaterThan(0);
    expect(input.textContent?.length ?? 0).toBeLessThan('pwd'.length + 1);
    await act(async () => { await p!; });
    expect(seen).toEqual(['pwd']);
    expect(input.textContent ?? '').toBe('');
  });

  it('keydown during a typed run returns aborted and keeps already-typed chars', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    const { container } = render(
      <Terminal ref={ref} onCommand={(cmd) => seen.push(cmd)} />
    );
    await flush();
    const input = findInput(container);
    let p: Promise<unknown>;
    act(() => { p = ref.current!.run(DEFAULT_KEY, 'echo hello world', { typed: { delay: 50 } }); });
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    const partial = input.textContent ?? '';
    expect(partial.length).toBeGreaterThan(0);
    expect(partial.length).toBeLessThan('echo hello world'.length);
    act(() => { fireEvent.keyDown(input, { key: 'x' }); });
    let result;
    await act(async () => { result = await p!; });
    expect(result).toEqual({ status: 'aborted' });
    expect(seen).toEqual([]);
    expect(input.textContent ?? '').toBe(partial);
  });

  it('pointer-down on the pane returns aborted', async () => {
    const ref = createRef<TerminalHandle>();
    const { container } = render(<Terminal ref={ref} />);
    await flush();
    const input = findInput(container);
    let p: Promise<unknown>;
    act(() => { p = ref.current!.run(DEFAULT_KEY, 'ls', { typed: { delay: 50 } }); });
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    const pane = input.closest('div[class]')!.parentElement!.parentElement!;
    act(() => { fireEvent.pointerDown(pane); });
    let result;
    await act(async () => { result = await p!; });
    expect(result).toEqual({ status: 'aborted' });
  });

  it('typed: true uses the default per-char delay', async () => {
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} />);
    await flush();
    const started = Date.now();
    await act(async () => { await ref.current!.run(DEFAULT_KEY, 'abc', { typed: true }); });
    const elapsed = Date.now() - started;
    expect(elapsed).toBeGreaterThan(80);
  });

  it('typed omitted submits instantly', async () => {
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} />);
    await flush();
    const started = Date.now();
    await act(async () => { await ref.current!.run(DEFAULT_KEY, 'pwd'); });
    expect(Date.now() - started).toBeLessThan(40);
  });

  it('routes to the named tab even when it is not the active one', async () => {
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
    // Alpha starts active; after a focus-on-run the target becomes active.
    expect(ref.current!.getLayout().activeTab).toBe('alpha');
    await act(async () => { await ref.current!.run('bravo', 'hi'); });
    expect(received).toEqual(['hi']);
    expect(ref.current!.getLayout().activeTab).toBe('bravo');
  });

  it('focus: false never shifts browser focus to the target pane', async () => {
    const received: string[] = [];
    const prog: Program = {
      name: 'listen',
      async run(ctx) {
        while (!ctx.signal.aborted) {
          const v = await ctx.prompt();
          received.push(v);
        }
      },
    };
    const ref = createRef<TerminalHandle>();
    const { container } = render(
      <Terminal
        ref={ref}
        tabs={[
          { label: 'A', key: 'alpha' },
          { label: 'B', key: 'bravo', program: prog },
        ]}
      />
    );
    await flush();
    // Focus alpha's input explicitly, then check it doesn't move.
    const inputs = container.querySelectorAll<HTMLElement>('[contenteditable]');
    const alphaInput = inputs[0];
    alphaInput.focus();
    await act(async () => { await ref.current!.run('bravo', 'hi', { focus: false, typed: { delay: 10 } }); });
    expect(received).toEqual(['hi']);
    expect(document.activeElement).toBe(alphaInput);
  });

  it('focus: false keeps the originally active tab, but still runs', async () => {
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
    await act(async () => { await ref.current!.run('bravo', 'hi', { focus: false }); });
    expect(received).toEqual(['hi']);
    expect(ref.current!.getLayout().activeTab).toBe('alpha');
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
    await act(async () => { await ref.current!.run('prog', 'one two'); });
    expect(received).toEqual(['one two']);
  });

  it('two synchronous runs see each other state changes (mkdir a, mkdir b)', async () => {
    const treesSeen: Array<string[]> = [];
    const Harness = () => {
      const r = createRef<TerminalHandle>();
      const [tree, setTree] = React.useState<Tree>({});
      React.useEffect(() => { treesSeen.push(Object.keys(tree).sort()); }, [tree]);
      React.useEffect(() => {
        (async () => {
          if (!r.current) return;
          await Promise.all([
            r.current.run(DEFAULT_KEY, 'mkdir a'),
            r.current.run(DEFAULT_KEY, 'mkdir b'),
          ]);
        })();
      // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return <Terminal ref={r} tree={tree} onTreeChange={setTree} />;
    };
    render(<Harness />);
    await flush(40);
    const final = treesSeen[treesSeen.length - 1];
    expect(final).toEqual(['a', 'b']);
  });

  it('history: a later `history` command sees commands committed earlier', async () => {
    // Regression: with execute reading history through a captured closure,
    // the first command committed after mount never appeared in later
    // `history` output once the tree/cwd deps were removed.
    const outputs: string[] = [];
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        onCommand={(cmd, result) => {
          if (cmd !== 'history') return;
          if (Array.isArray(result.output)) outputs.push(...result.output);
          else if (typeof result.output === 'string') outputs.push(result.output);
        }}
      />
    );
    await flush();
    await act(async () => { await ref.current!.run(DEFAULT_KEY, 'pwd'); });
    await flush();
    await act(async () => { await ref.current!.run(DEFAULT_KEY, 'history'); });
    expect(outputs.some((l) => l.includes('pwd'))).toBe(true);
  });

  it('cross-tab synchronous runs share the filesystem (mkdir a on alpha, mkdir b on bravo)', async () => {
    // A later `ls` reflects both the directory the other tab created and
    // the one this tab created only if both panes write through the same
    // synchronous tree ref. Observed through `onCommand` — the parent
    // Terminal owns the tree internally.
    const outputs: string[] = [];
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        tabs={[
          { label: 'A', key: 'alpha' },
          { label: 'B', key: 'bravo' },
        ]}
        onCommand={(cmd, result) => {
          if (cmd !== 'ls') return;
          if (Array.isArray(result.output)) outputs.push(...result.output);
          else if (typeof result.output === 'string') outputs.push(result.output);
        }}
      />
    );
    await flush();
    await act(async () => {
      await Promise.all([
        ref.current!.run('alpha', 'mkdir a', { focus: false }),
        ref.current!.run('bravo', 'mkdir b', { focus: false }),
      ]);
    });
    // Drain the queue, then ls either tab — the result must list both.
    await act(async () => { await ref.current!.run('alpha', 'ls', { focus: false }); });
    const joined = outputs.join('\n');
    expect(joined).toMatch(/\ba\b/);
    expect(joined).toMatch(/\bb\b/);
  });

  it('two synchronous runs: cd then pwd see the updated cwd', async () => {
    const outputs: string[] = [];
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        initialTree={{ docs: { type: 'dir', contents: {} } }}
        onCommand={(cmd, result) => {
          if (cmd === 'pwd' && typeof result.output === 'string') {
            outputs.push(result.output);
          }
        }}
      />
    );
    await flush();
    await act(async () => {
      await Promise.all([
        ref.current!.run(DEFAULT_KEY, 'cd docs'),
        ref.current!.run(DEFAULT_KEY, 'pwd'),
      ]);
    });
    expect(outputs).toEqual(['/docs']);
  });

  it('two runs on the same tab execute in order', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} onCommand={(cmd) => seen.push(cmd)} />);
    await flush();
    let first: Promise<unknown>;
    let second: Promise<unknown>;
    act(() => {
      first = ref.current!.run(DEFAULT_KEY, 'first', { typed: { delay: 20 } });
      second = ref.current!.run(DEFAULT_KEY, 'second');
    });
    let r1, r2;
    await act(async () => { r1 = await first!; r2 = await second!; });
    expect(r1).toEqual({ status: 'ready' });
    expect(r2).toEqual({ status: 'ready' });
    expect(seen).toEqual(['first', 'second']);
  });

  it('a cancelled first run still releases the queued second run', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    const { container } = render(
      <Terminal ref={ref} onCommand={(cmd) => seen.push(cmd)} />
    );
    await flush();
    const input = findInput(container);
    let first: Promise<unknown>;
    let second: Promise<unknown>;
    act(() => {
      first = ref.current!.run(DEFAULT_KEY, 'first', { typed: { delay: 80 } });
      // Queue a second run; it waits for the first to resolve.
      second = ref.current!.run(DEFAULT_KEY, 'pwd');
    });
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    // Visitor hands control back during the first run.
    act(() => { fireEvent.keyDown(input, { key: 'x' }); });
    let r1, r2;
    await act(async () => { r1 = await first!; r2 = await second!; });
    expect(r1).toEqual({ status: 'aborted' });
    expect(r2).toEqual({ status: 'ready' });
    expect(seen).toEqual(['pwd']);
  });

  it('an untyped queued run after a program launch routes to program stdin, not the shell', async () => {
    const received: string[] = [];
    const seen: string[] = [];
    // The custom command launches a program that immediately prompts.
    // Firing the prompt is synchronous inside the submit path, which
    // releases the next queued run — the routing check must see the
    // program as running, not read a stale render-time boolean.
    const asker: Command = {
      name: 'ask',
      description: 'ask: prompts for input',
      execute: () => ({
        program: {
          name: 'ask',
          async run(ctx) {
            const v = await ctx.prompt();
            received.push(v);
            await new Promise(() => {}); // park
          },
        },
      }),
    };
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        commands={[asker]}
        onCommand={(cmd) => seen.push(cmd)}
      />
    );
    await flush();
    await act(async () => {
      await Promise.all([
        ref.current!.run(DEFAULT_KEY, 'ask'),
        ref.current!.run(DEFAULT_KEY, 'answer'),
      ]);
    });
    // Only `ask` dispatched to the shell; `answer` went to the program.
    expect(seen).toEqual(['ask']);
    expect(received).toEqual(['answer']);
  });

  it('runs on different tabs execute in parallel', async () => {
    const receivedA: string[] = [];
    const receivedB: string[] = [];
    const prog = (sink: string[]): Program => ({
      name: 'sink',
      async run(ctx) {
        while (!ctx.signal.aborted) {
          const v = await ctx.prompt();
          sink.push(v);
        }
      },
    });
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        tabs={[
          { label: 'A', key: 'a', program: prog(receivedA) },
          { label: 'B', key: 'b', program: prog(receivedB) },
        ]}
      />
    );
    await flush();
    const started = Date.now();
    // Each run types 'x' twice at 50ms/char. If serialized the total would
    // approach 200ms; parallel keeps it near 100ms.
    await act(async () => {
      await Promise.all([
        ref.current!.run('a', 'xx', { typed: { delay: 50 } }),
        ref.current!.run('b', 'yy', { typed: { delay: 50 } }),
      ]);
    });
    const elapsed = Date.now() - started;
    expect(receivedA).toEqual(['xx']);
    expect(receivedB).toEqual(['yy']);
    expect(elapsed).toBeLessThan(180);
  });

  it('clears a half-typed line before the replay (Ctrl-U semantics)', async () => {
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    const { container } = render(
      <Terminal ref={ref} onCommand={(cmd) => seen.push(cmd)} />
    );
    await flush();
    const input = findInput(container);
    // Simulate a half-typed line.
    input.textContent = 'junk';
    fireEvent.input(input);
    await act(async () => { await ref.current!.run(DEFAULT_KEY, 'pwd'); });
    expect(seen).toEqual(['pwd']);
  });

  it('emits shell:command on the bus for programmatic submissions', async () => {
    const bus = createBus<{ 'shell:command': ShellCommandEvent }>();
    const events: ShellCommandEvent[] = [];
    bus.on('shell:command', (ev) => { if (ev) events.push(ev); });
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} bus={bus} />);
    await flush();
    await act(async () => { await ref.current!.run(DEFAULT_KEY, 'pwd'); });
    expect(events).toHaveLength(1);
    expect(events[0].command).toBe('pwd');
    expect(events[0].ok).toBe(true);
  });

  it('signal aborted while queued resolves aborted without typing or submitting', async () => {
    // A long-running program that never resolves readiness on its own.
    const parker: Program = {
      name: 'park',
      async run(ctx) { await new Promise(() => { void ctx; }); },
    };
    const parkCmd: Command = {
      name: 'park',
      description: 'park: hangs',
      execute: () => ({ program: parker }),
    };
    const seen: string[] = [];
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        commands={[parkCmd]}
        onCommand={(cmd) => seen.push(cmd)}
      />
    );
    await flush();
    // First call starts the parker; its ready wait never resolves.
    const first = ref.current!.run(DEFAULT_KEY, 'park');
    void first;
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    // Second call joins the queue behind the parker. Aborting its signal
    // must release it without typing or submitting its line.
    const ac = new AbortController();
    const p = ref.current!.run(DEFAULT_KEY, 'pwd', { signal: ac.signal });
    ac.abort();
    let result;
    await act(async () => { result = await p; });
    expect(result).toEqual({ status: 'aborted' });
    expect(seen).toEqual(['park']);
  });

  it('signal aborted before Enter resolves aborted', async () => {
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} />);
    await flush();
    const ac = new AbortController();
    let p: Promise<unknown>;
    act(() => { p = ref.current!.run(DEFAULT_KEY, 'ls', { typed: { delay: 50 }, signal: ac.signal }); });
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    ac.abort();
    let result;
    await act(async () => { result = await p!; });
    expect(result).toEqual({ status: 'aborted' });
  });

  it('ready: shell command with no program resolves after the prompt is back', async () => {
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} />);
    await flush();
    const result = await act(async () => ref.current!.run(DEFAULT_KEY, 'pwd'));
    expect(result).toEqual({ status: 'ready' });
  });

  it('ready: a prompting program means the pane is ready for the next line', async () => {
    let promptReached = false;
    const asker: Program = {
      name: 'ask',
      async run(ctx) {
        promptReached = true;
        await ctx.prompt();
        // Park here so the program doesn't exit before we assert.
        await new Promise(() => {});
      },
    };
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        tabs={[{ label: 'A', key: 'a', program: asker }]}
      />
    );
    await flush();
    expect(promptReached).toBe(true);
    const result = await act(async () => ref.current!.run('a', 'hello'));
    expect(result).toEqual({ status: 'ready' });
  });

  it('ready: resolves when a launched program exits without prompting', async () => {
    // A tab whose `program` runs to completion locks the pane via the
    // first-program exit policy. The `run()` here won't type — it will be
    // refused — but the setup lets us drive a different scenario below.
    // Instead, exercise the exit-as-ready path through the shell: register
    // a custom command that returns a program which exits immediately.
    const quick: Command = {
      name: 'quick',
      description: 'quick: exits immediately',
      execute: () => ({
        program: {
          name: 'quick',
          async run() { /* resolve immediately */ },
        },
      }),
    };
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} commands={[quick]} />);
    await flush();
    const result = await act(async () => ref.current!.run(DEFAULT_KEY, 'quick'));
    expect(result).toEqual({ status: 'ready' });
  });

  it('focus brings a hidden tab forward even in narrow mode', async () => {
    // `useNarrowWrapper` enters narrow mode through a ResizeObserver entry,
    // not clientWidth or a `resize` event. Mock RO so we can fire an entry
    // with contentRect.width = 300 and watch the layout flip to narrow —
    // otherwise the test could pass against a regression confined to the
    // narrow-mode path.
    type ROCallback = (entries: Array<{ contentRect: { width: number } }>) => void;
    const callbacks: ROCallback[] = [];
    const g = globalThis as unknown as { ResizeObserver: unknown };
    const originalRO = g.ResizeObserver;
    class MockResizeObserver {
      private cb: ROCallback;
      constructor(cb: ROCallback) { this.cb = cb; callbacks.push(cb); }
      observe() {}
      unobserve() {}
      disconnect() {
        const i = callbacks.indexOf(this.cb);
        if (i >= 0) callbacks.splice(i, 1);
      }
    }
    g.ResizeObserver = MockResizeObserver;
    try {
      const received: string[] = [];
      const prog: Program = {
        name: 'listen',
        async run(ctx) {
          while (!ctx.signal.aborted) {
            const v = await ctx.prompt();
            received.push(v);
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
      // Fire a 300px entry so `useNarrowWrapper` dispatches setNarrow(true).
      await act(async () => {
        callbacks.forEach((cb) => cb([{ contentRect: { width: 300 } }]));
      });
      expect(ref.current!.getLayout().narrow).toBe(true);
      // Alpha is active. run('bravo') must bring bravo forward and still submit.
      await act(async () => { await ref.current!.run('bravo', 'hi'); });
      expect(received).toEqual(['hi']);
      expect(ref.current!.getLayout().activeTab).toBe('bravo');
    } finally {
      g.ResizeObserver = originalRO;
    }
  });

  it('ready: typeahead to a busy program is also treated as ready', async () => {
    const received: string[] = [];
    const prog: Program = {
      name: 'collect',
      async run(ctx) {
        // Busy-wait for a tick before asking for input so the first call
        // reaches us as typeahead instead of a live prompt.
        await new Promise(r => setTimeout(r, 30));
        while (!ctx.signal.aborted) {
          const v = await ctx.prompt();
          received.push(v);
        }
      },
    };
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} tabs={[{ label: 'A', key: 'a', program: prog }]} />);
    await flush();
    // Fire while the program hasn't yet called prompt() — the line should
    // queue and run() should still resolve ready right away.
    const result = await act(async () => ref.current!.run('a', 'queued'));
    expect(result).toEqual({ status: 'ready' });
    await act(async () => { await new Promise(r => setTimeout(r, 50)); });
    expect(received).toEqual(['queued']);
  });

  it('aborted: the Terminal unmounting mid-run resolves the pending run', async () => {
    const ref = createRef<TerminalHandle>();
    const { unmount } = render(<Terminal ref={ref} />);
    await flush();
    let p: Promise<unknown>;
    act(() => { p = ref.current!.run(DEFAULT_KEY, 'ls', { typed: { delay: 50 } }); });
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    unmount();
    let result;
    await act(async () => { result = await p!; });
    expect(result).toEqual({ status: 'aborted' });
  });

  it('run() against a newly-created tab in the same task waits for the pane to register', async () => {
    const ref = createRef<TerminalHandle>();
    const seen: string[] = [];
    render(
      <Terminal
        ref={ref}
        tabs={[{ label: 'A', key: 'alpha' }]}
        onCommand={(cmd) => seen.push(cmd)}
      />
    );
    await flush();
    let key = '';
    let result: unknown;
    // No `await flush()` between newTab and run — the pane's registration
    // effect hasn't fired yet when run() is called.
    await act(async () => {
      key = ref.current!.newTab({ key: 'scratch' });
      result = await ref.current!.run(key, 'pwd');
    });
    expect(result).toEqual({ status: 'ready' });
    expect(seen).toEqual(['pwd']);
  });

  it('a blank shell line is a no-op (matches visitor Enter behavior)', async () => {
    const seen: string[] = [];
    const bus = createBus<{ 'shell:command': ShellCommandEvent }>();
    const events: ShellCommandEvent[] = [];
    bus.on('shell:command', (ev) => { if (ev) events.push(ev); });
    const ref = createRef<TerminalHandle>();
    render(<Terminal ref={ref} bus={bus} onCommand={(cmd) => seen.push(cmd)} />);
    await flush();
    const result = await act(async () => ref.current!.run(DEFAULT_KEY, '   '));
    expect(result).toEqual({ status: 'ready' });
    // No command dispatched, no bus event fired.
    expect(seen).toEqual([]);
    expect(events).toEqual([]);
  });

  it('refuses with locked when the pane locks mid-type', async () => {
    const seen: string[] = [];
    // A first-program that exits after a short delay locks the pane
    // partway through a typed replay targeted at it.
    let exitNow: (() => void) | null = null;
    const quit: Program = {
      name: 'quit',
      async run() {
        await new Promise<void>((resolve) => { exitNow = resolve; });
      },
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
    let p: Promise<unknown>;
    act(() => { p = ref.current!.run('p', 'ls -la', { typed: { delay: 20 } }); });
    // Fire the program's exit mid-type. The pane will lock on the next
    // tick; the run should refuse rather than submit after that.
    await act(async () => { await new Promise(r => setTimeout(r, 30)); exitNow!(); });
    let result;
    await act(async () => { result = await p!; });
    expect(result).toEqual({ status: 'refused', reason: 'locked' });
  });

  it('a throwing onCommand still fulfills run() as ready, surfacing the error', async () => {
    const ref = createRef<TerminalHandle>();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    // `reportError` exists in modern runtimes; stub it off so console.error
    // is what the catch falls back to for this test.
    const prevReport = (globalThis as { reportError?: unknown }).reportError;
    (globalThis as { reportError?: unknown }).reportError = undefined;
    try {
      render(<Terminal ref={ref} onCommand={() => { throw new Error('host bug'); }} />);
      await flush();
      const result = await act(async () => ref.current!.run(DEFAULT_KEY, 'pwd'));
      expect(result).toEqual({ status: 'ready' });
      expect(err).toHaveBeenCalledTimes(1);
      expect((err.mock.calls[0][0] as Error).message).toBe('host bug');
    } finally {
      err.mockRestore();
      (globalThis as { reportError?: unknown }).reportError = prevReport;
    }
  });

  it('aborted: closing the target tab mid-run resolves aborted', async () => {
    const ref = createRef<TerminalHandle>();
    render(
      <Terminal
        ref={ref}
        tabs={[
          { label: 'A', key: 'alpha' },
          { label: 'B', key: 'bravo' },
        ]}
      />
    );
    await flush();
    let p: Promise<unknown>;
    act(() => { p = ref.current!.run('bravo', 'ls', { typed: { delay: 50 } }); });
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    act(() => { ref.current!.closeTab('bravo'); });
    let result;
    await act(async () => { result = await p!; });
    expect(result).toEqual({ status: 'aborted' });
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
