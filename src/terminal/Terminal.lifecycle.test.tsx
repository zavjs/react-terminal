// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { StrictMode } from 'react';
import { render, act, fireEvent } from '@testing-library/react';
import Terminal from './index';
import { createBus } from './utils/bus';
import type { Program } from './types';

const flush = (ms = 20) =>
  act(async () => { await new Promise(r => setTimeout(r, ms)); });

afterEach(() => {
  vi.useRealTimers();
});

describe('Terminal lifecycle', () => {
  it('tab program runs exactly once under StrictMode and leaves the pane editable', async () => {
    let runs = 0;
    const comms: Program = {
      name: 'comms',
      async run(ctx) {
        runs++;
        ctx.setPrompt('[#ops] > ');
        // Block forever on prompt — under StrictMode the first run must not
        // print [Process completed] or lock the input.
        while (!ctx.signal.aborted) await ctx.prompt();
      },
    };

    const { container, unmount } = render(
      <StrictMode>
        <Terminal tabs={[{ label: 'sh' }, { label: 'COMMS', program: comms }]} />
      </StrictMode>
    );
    await flush();

    expect(runs).toBe(1);
    expect(container.textContent).not.toContain('[Process completed]');
    expect(container.textContent).toContain('[#ops] > ');
    const editable = container.querySelector('[contenteditable="true"]');
    expect(editable).not.toBeNull();

    unmount();
  });

  it('closing a tab aborts its program', async () => {
    let seenSignal: AbortSignal | null = null;
    const prog: Program = {
      name: 'blocker',
      async run(ctx) {
        seenSignal = ctx.signal;
        while (!ctx.signal.aborted) await ctx.prompt();
      },
    };

    const { container, unmount } = render(
      <Terminal tabs={[{ label: 'a', program: prog }, { label: 'b' }]} />
    );
    await flush();
    expect(seenSignal).not.toBeNull();
    expect(seenSignal!.aborted).toBe(false);

    const closeBtns = container.querySelectorAll('button');
    // First "×" close button targets tab a.
    const closeA = Array.from(closeBtns).find(b => b.textContent === '×');
    expect(closeA).toBeTruthy();
    fireEvent.click(closeA!, { stopPropagation: () => {} });
    await flush();
    expect(seenSignal!.aborted).toBe(true);

    unmount();
  });

  it('unmounting Terminal aborts all programs and services', async () => {
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];
    const prog: Program = {
      name: 'p', async run(ctx) {
        signals.push(ctx.signal);
        while (!ctx.signal.aborted) await ctx.prompt();
      },
    };
    const svc: Program = {
      name: 's', async run(ctx) {
        signals.push(ctx.signal);
        await new Promise(() => {});
      },
    };

    const { unmount } = render(
      <Terminal tabs={[{ label: 'a', program: prog }]} services={[svc]} />
    );
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });

    expect(signals.length).toBe(2);
    expect(signals.every(s => !s.aborted)).toBe(true);

    unmount();
    // Deferred teardown is scheduled on a 0ms timer; advance past it.
    await act(async () => { await vi.advanceTimersByTimeAsync(5); });

    expect(signals.every(s => s.aborted)).toBe(true);
  });

  it('a service hears events a tab program sends synchronously at run() start', async () => {
    let heard = false;
    const comms: Program = {
      name: 'comms',
      async run(ctx) {
        ctx.bus.send('comms:ready');
        while (!ctx.signal.aborted) await ctx.prompt();
      },
    };
    const svc: Program = {
      name: 'listener',
      async run(ctx) {
        ctx.bus.on('comms:ready', () => { heard = true; });
        await new Promise(() => {});
      },
    };

    const { unmount } = render(
      <Terminal tabs={[{ label: 'COMMS', program: comms }]} services={[svc]} />
    );
    await flush();
    expect(heard).toBe(true);
    unmount();
  });

  it('Ctrl-C invokes onInterrupt and does not abort the program', async () => {
    let signal: AbortSignal | null = null;
    let interrupts = 0;
    const prog: Program = {
      name: 'trap',
      async run(ctx) {
        signal = ctx.signal;
        ctx.setPrompt('> ');
        ctx.onInterrupt(() => { interrupts++; });
        while (!ctx.signal.aborted) await ctx.prompt();
      },
    };

    const { container, unmount } = render(
      <Terminal tabs={[{ label: 'a', program: prog }]} />
    );
    await flush();

    const editable = container.querySelector('[contenteditable="true"]') as HTMLElement;
    expect(editable).not.toBeNull();
    fireEvent.keyDown(editable, { key: 'c', ctrlKey: true });
    await flush();

    expect(interrupts).toBe(1);
    expect(signal!.aborted).toBe(false);
    unmount();
  });

  it('first program exit prints [Process completed] and locks input', async () => {
    const prog: Program = {
      name: 'exits',
      async run() { return; },
    };
    const { container, unmount } = render(
      <Terminal tabs={[{ label: 'a', program: prog }]} />
    );
    await flush();
    expect(container.textContent).toContain('[Process completed]');
    const locked = container.querySelector('[contenteditable="false"]');
    expect(locked).not.toBeNull();
    unmount();
  });

  it('closes an open line (no trailing \\n) when the program exits', async () => {
    const prog: Program = {
      name: 'half',
      async run(ctx) {
        ctx.write('abc');           // no trailing newline — line stays open
        ctx.write('\r\x1b[2Kxyz');  // overwrite
        // exit without closing
      },
    };
    const { container, unmount } = render(
      <Terminal tabs={[{ label: 'a', program: prog }]} />
    );
    await flush();
    // Final line should render 'xyz' (open line was finalized on exit).
    expect(container.textContent).toContain('xyz');
    expect(container.textContent).not.toContain('abc');
    unmount();
  });

  it('initialLayout opens the terminal already split', async () => {
    const prog: Program = {
      name: 'p', async run(ctx) { while (!ctx.signal.aborted) await ctx.prompt(); },
    };
    const { container, unmount } = render(
      <Terminal
        tabs={[{ label: 'a', key: 'A', program: prog }, { label: 'b', key: 'B' }]}
        initialLayout={{ direction: 'row', panes: ['A', 'B'] }}
      />
    );
    await flush();

    // Both panes mount with an editable input, split renders a separator.
    const editables = container.querySelectorAll('[contenteditable="true"]');
    expect(editables.length).toBe(2);
    expect(container.querySelector('[role="separator"]')).not.toBeNull();
    unmount();
  });

  it('initialLayout is ignored when a reference cannot be resolved', async () => {
    const { container, unmount } = render(
      <Terminal
        tabs={[{ label: 'a', key: 'A' }, { label: 'b' }]}
        initialLayout={{ direction: 'row', panes: ['A', 'MISSING'] }}
      />
    );
    await flush();
    expect(container.querySelector('[role="separator"]')).toBeNull();
    unmount();
  });

  it('split layout does not re-parent panes: closing the split keeps the surviving pane alive', async () => {
    let outputs = 0;
    const emitter: Program = {
      name: 'em',
      async run(ctx) {
        ctx.print('hello');
        outputs++;
        while (!ctx.signal.aborted) await ctx.prompt();
      },
    };
    const { container, unmount } = render(
      <Terminal
        tabs={[{ label: 'a', key: 'A', program: emitter }, { label: 'b', key: 'B' }]}
        initialLayout={{ direction: 'row', panes: ['A', 'B'] }}
      />
    );
    await flush();
    expect(outputs).toBe(1);
    expect(container.textContent).toContain('hello');

    // Close tab B (the non-focused split side) — layout collapses to single;
    // tab A keeps its log. React must not have remounted TerminalPane A.
    const closeBtns = Array.from(container.querySelectorAll('button')).filter(
      b => b.textContent === '×'
    );
    // Second × belongs to B (visibleIds = [A, B]).
    fireEvent.click(closeBtns[1]!, { stopPropagation: () => {} });
    await flush();

    expect(outputs).toBe(1); // program did not re-run
    expect(container.textContent).toContain('hello'); // log survived
    expect(container.querySelector('[role="separator"]')).toBeNull();
    unmount();
  });

  it('closing the focused split side collapses to the other pane', async () => {
    const prog: Program = {
      name: 'p', async run(ctx) { while (!ctx.signal.aborted) await ctx.prompt(); },
    };
    const { container, unmount } = render(
      <Terminal
        tabs={[{ label: 'a', key: 'A', program: prog }, { label: 'b', key: 'B' }]}
        initialLayout={{ direction: 'row', panes: ['A', 'B'] }}
      />
    );
    await flush();

    // Close A (the focused pane). Split collapses; B is the sole pane.
    const closeBtns = Array.from(container.querySelectorAll('button')).filter(
      b => b.textContent === '×'
    );
    fireEvent.click(closeBtns[0]!, { stopPropagation: () => {} });
    await flush();

    expect(container.querySelector('[role="separator"]')).toBeNull();
    const editables = container.querySelectorAll('[contenteditable="true"]');
    expect(editables.length).toBe(1);
    unmount();
  });

  it('visible but unfocused pane does not get an unread dot on output', async () => {
    const bg: Program = {
      name: 'bg',
      async run(ctx) {
        await ctx.sleep(10);
        ctx.print('ping');
        while (!ctx.signal.aborted) await ctx.prompt();
      },
    };
    const { container, unmount } = render(
      <Terminal
        tabs={[{ label: 'active', key: 'A' }, { label: 'bg', key: 'B', program: bg }]}
        initialLayout={{ direction: 'row', panes: ['A', 'B'] }}
      />
    );
    await flush(50);

    // The visible bg pane fired `onOutput` but, because it is visible, its
    // tab label must not sprout an unread dot.
    const dotCount = (container.textContent?.match(/•/g) ?? []).length;
    expect(dotCount).toBe(0);
    unmount();
  });

  it('closing the focused side of a split collapses to the other visible pane', async () => {
    const { container, unmount } = render(
      <Terminal
        tabs={[{ label: 'LEFT', key: 'L' }, { label: 'RIGHT', key: 'R' }, { label: 'EXTRA' }]}
        initialLayout={{ direction: 'row', panes: ['L', 'R'] }}
      />
    );
    await flush();

    // Initial: all three panes are mounted (LEFT + RIGHT visible via the
    // split, EXTRA hidden with display:none). Separator confirms split.
    expect(container.querySelectorAll('[contenteditable="true"]').length).toBe(3);
    expect(container.querySelector('[role="separator"]')).not.toBeNull();

    // Close LEFT (the focused pane in the split). The split must
    // collapse to RIGHT — EXTRA must not be promoted into the split.
    const closeBtns = Array.from(container.querySelectorAll('button')).filter(b => b.textContent === '×');
    // Order in tab bar: LEFT, RIGHT, EXTRA → close the first.
    fireEvent.click(closeBtns[0]!, { stopPropagation: () => {} });
    await flush();

    expect(container.querySelector('[role="separator"]')).toBeNull();
    // RIGHT + EXTRA remain mounted; only RIGHT is visible.
    expect(container.querySelectorAll('[contenteditable="true"]').length).toBe(2);
    unmount();
  });

  it('clicking the other visible split pane moves focus but keeps slot positions', async () => {
    const { container, unmount } = render(
      <Terminal
        tabs={[{ label: 'LEFT', key: 'L' }, { label: 'RIGHT', key: 'R' }]}
        initialLayout={{ direction: 'row', panes: ['L', 'R'] }}
      />
    );
    await flush();

    const paneWraps = Array.from(container.querySelectorAll('[contenteditable]'))
      .map(el => el.closest('div[style*="grid"]')) as (HTMLElement | null)[];
    // Before click: LEFT is focused (first slot), RIGHT is unfocused (second
    // slot). Grid areas are set per-pane via inline style; read the inline
    // grid-column value for a stable identity check.
    const styleOf = (el: HTMLElement | null) => el?.getAttribute('style') ?? '';
    const leftColBefore = styleOf(paneWraps[0]);
    const rightColBefore = styleOf(paneWraps[1]);

    // Find the RIGHT pane's editable and click to focus it.
    const editables = container.querySelectorAll('[contenteditable="true"]');
    expect(editables.length).toBe(2);
    fireEvent.pointerDown(editables[1]);
    await flush();

    // Panes must still render at the same grid positions — LEFT pane keeps
    // its grid-column, RIGHT pane keeps its grid-column. Only the focus
    // outline (via `paneFocused` class) should have moved.
    const paneWrapsAfter = Array.from(container.querySelectorAll('[contenteditable]'))
      .map(el => el.closest('div[style*="grid"]')) as (HTMLElement | null)[];
    expect(styleOf(paneWrapsAfter[0])).toBe(leftColBefore);
    expect(styleOf(paneWrapsAfter[1])).toBe(rightColBefore);
    unmount();
  });

  it('splitter arrow keys nudge ratio within clamp bounds', async () => {
    const { container, unmount } = render(
      <Terminal
        tabs={[{ label: 'a', key: 'A' }, { label: 'b', key: 'B' }]}
        initialLayout={{ direction: 'row', panes: ['A', 'B'], ratio: 0.5 }}
      />
    );
    await flush();

    const sep = container.querySelector('[role="separator"]') as HTMLElement;
    expect(sep).not.toBeNull();
    expect(sep.getAttribute('aria-valuenow')).toBe('50');

    fireEvent.keyDown(sep, { key: 'ArrowRight' });
    await flush();
    expect(sep.getAttribute('aria-valuenow')).toBe('55');

    // Nudge past the upper clamp (0.8 = 80) — enough presses to overshoot.
    for (let i = 0; i < 20; i++) fireEvent.keyDown(sep, { key: 'ArrowRight' });
    await flush();
    expect(sep.getAttribute('aria-valuenow')).toBe('80');

    unmount();
  });

  it('output in an inactive tab sets the unread dot; activating the tab clears it', async () => {
    const bus = createBus();
    const bg: Program = {
      name: 'bg',
      async run(ctx) {
        // Wait a tick then print — tab is inactive.
        await ctx.sleep(10);
        ctx.print('ping');
        while (!ctx.signal.aborted) await ctx.prompt();
      },
    };

    const { container, unmount } = render(
      <Terminal
        bus={bus}
        tabs={[{ label: 'active' }, { label: 'bg', program: bg }]}
      />
    );
    await flush(50);

    // Unread dot renders as • in the inactive tab's label. Count them.
    const countDots = () =>
      (container.textContent?.match(/•/g) ?? []).length;
    expect(countDots()).toBe(1);

    // Click the bg tab (its label contains 'bg'); the dot should clear.
    const bgTab = Array.from(container.querySelectorAll('span')).find(
      el => el.textContent?.replace('•', '') === 'bg'
    );
    expect(bgTab).toBeTruthy();
    fireEvent.click(bgTab!);
    await flush();
    expect(countDots()).toBe(0);
    unmount();
  });

  it('changing the chrome prop at runtime does not remount the pane', async () => {
    let runs = 0;
    const prog: Program = {
      name: 'counter',
      async run(ctx) {
        runs++;
        ctx.print(`run #${runs}`);
        while (!ctx.signal.aborted) await ctx.prompt();
      },
    };

    const { container, rerender, unmount } = render(
      <Terminal chrome="mac-modern" tabs={[{ label: 'sh', program: prog }]} />
    );
    await flush();
    expect(runs).toBe(1);
    expect(container.textContent).toContain('run #1');
    expect(
      container.querySelector('[data-part="window"]')?.getAttribute('data-chrome')
    ).toBe('mac-modern');

    rerender(
      <Terminal chrome="mac-classic" tabs={[{ label: 'sh', program: prog }]} />
    );
    await flush();

    expect(runs).toBe(1);
    expect(container.textContent).toContain('run #1');
    expect(
      container.querySelector('[data-part="window"]')?.getAttribute('data-chrome')
    ).toBe('mac-classic');

    unmount();
  });
});
