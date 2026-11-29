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
});
