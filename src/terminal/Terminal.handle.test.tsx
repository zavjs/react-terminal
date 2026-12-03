// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { createRef } from 'react';
import { render, act } from '@testing-library/react';
import Terminal from './index';
import type { TerminalHandle } from './types';
import type { TerminalLayout } from './hooks/layoutSnapshot';
import type { Program } from './types';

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
