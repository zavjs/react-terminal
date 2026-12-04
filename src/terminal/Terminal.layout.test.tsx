// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, act, fireEvent } from '@testing-library/react';
import Terminal from './index';
import type { TerminalLayout } from './hooks/layoutSnapshot';

const flush = (ms = 20) =>
  act(async () => { await new Promise(r => setTimeout(r, ms)); });

describe('Terminal onLayoutChange', () => {
  it('fires once after mount with the initial snapshot (keys, no split)', async () => {
    const changes: TerminalLayout[] = [];
    render(
      <Terminal
        tabs={[{ label: 'A', key: 'alpha' }, { label: 'B', key: 'bravo' }]}
        onLayoutChange={(l) => changes.push(l)}
      />
    );
    await flush();
    expect(changes.length).toBeGreaterThanOrEqual(1);
    const first = changes[0];
    expect(first.activeTab).toBe('alpha');
    expect(first.tabs.map(t => t.key)).toEqual(['alpha', 'bravo']);
    expect(first.split).toBeNull();
  });

  it('fires on tab activation via click', async () => {
    const changes: TerminalLayout[] = [];
    const { container } = render(
      <Terminal
        tabs={[{ label: 'A', key: 'alpha' }, { label: 'B', key: 'bravo' }]}
        onLayoutChange={(l) => changes.push(l)}
      />
    );
    await flush();
    const before = changes.length;
    const tabs = container.querySelectorAll('[data-part="tab"]');
    fireEvent.click(tabs[1]);
    await flush();
    expect(changes.length).toBeGreaterThan(before);
    expect(changes[changes.length - 1].activeTab).toBe('bravo');
  });

  it('does not fire when clicking the already-active tab', async () => {
    const changes: TerminalLayout[] = [];
    const { container } = render(
      <Terminal
        tabs={[{ label: 'A', key: 'alpha' }, { label: 'B', key: 'bravo' }]}
        onLayoutChange={(l) => changes.push(l)}
      />
    );
    await flush();
    const before = changes.length;
    const tabs = container.querySelectorAll('[data-part="tab"]');
    fireEvent.click(tabs[0]);
    await flush();
    expect(changes.length).toBe(before);
  });

  it('fires on + (new tab) with a generated tab-<n> key', async () => {
    const changes: TerminalLayout[] = [];
    const { container } = render(
      <Terminal
        tabs={[{ label: 'A', key: 'alpha' }]}
        onLayoutChange={(l) => changes.push(l)}
      />
    );
    await flush();
    const before = changes.length;
    const plus = container.querySelector('[data-part="tabAdd"]') as HTMLButtonElement;
    fireEvent.click(plus);
    await flush();
    const last = changes[changes.length - 1];
    expect(changes.length).toBeGreaterThan(before);
    expect(last.tabs.length).toBe(2);
    expect(last.tabs[1].key).toBe('tab-1');
    expect(last.activeTab).toBe('tab-1');
  });

  it('inline arrow callback does not cause extra calls when nothing changed', async () => {
    const onChange = vi.fn();
    const Wrapper = () => {
      // New state triggers re-render without a state change in layout.
      const [, setTick] = useState(0);
      return (
        <>
          <button onClick={() => setTick((n) => n + 1)}>tick</button>
          <Terminal
            tabs={[{ label: 'A', key: 'alpha' }, { label: 'B', key: 'bravo' }]}
            onLayoutChange={(l) => onChange(l)}
          />
        </>
      );
    };
    const { getByText } = render(<Wrapper />);
    await flush();
    const afterMount = onChange.mock.calls.length;
    act(() => { fireEvent.click(getByText('tick')); });
    await flush();
    act(() => { fireEvent.click(getByText('tick')); });
    await flush();
    expect(onChange.mock.calls.length).toBe(afterMount);
  });
});
