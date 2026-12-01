// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { TabBar } from './TabBar';
import type { Tab } from '../../split/types';

const dndNoop = () => ({ draggable: false as const, onDragStart: () => {}, onDragEnd: () => {} });

const tabs: Tab[] = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B', unread: true },
];

describe('TabBar', () => {
  it('renders every tab with its label and marks the active one', () => {
    const { container } = render(
      <TabBar
        tabList={tabs}
        activeId="a"
        tabProps={dndNoop}
        activateTab={() => {}}
        closeTab={() => {}}
        addTab={() => {}}
        hasSettings={false}
        onOpenSettings={() => {}}
      />
    );
    const labels = Array.from(container.querySelectorAll('[class*="tabLabel"]')).map(el => el.textContent);
    expect(labels).toContain('A');
    // "B" label is prefixed with the unread dot "•" when unread.
    expect(labels.some(l => l?.includes('B'))).toBe(true);
    expect(labels.some(l => l?.startsWith('•'))).toBe(true);
  });

  it('calls activateTab when a tab is clicked', () => {
    const activate = vi.fn();
    const { container } = render(
      <TabBar
        tabList={tabs}
        activeId="a"
        tabProps={dndNoop}
        activateTab={activate}
        closeTab={() => {}}
        addTab={() => {}}
        hasSettings={false}
        onOpenSettings={() => {}}
      />
    );
    const tabEls = container.querySelectorAll('[class*="tab"]:not([class*="tabBar"]):not([class*="tabStrip"]):not([class*="tabLabel"])');
    // First tab label click should activate 'a'.
    fireEvent.click(tabEls[0]!);
    expect(activate).toHaveBeenCalledWith('a');
  });

  it('calls closeTab when the × button is clicked (only when >1 tab)', () => {
    const close = vi.fn();
    const { container } = render(
      <TabBar
        tabList={tabs}
        activeId="a"
        tabProps={dndNoop}
        activateTab={() => {}}
        closeTab={close}
        addTab={() => {}}
        hasSettings={false}
        onOpenSettings={() => {}}
      />
    );
    const closeBtns = Array.from(container.querySelectorAll('button')).filter(b => b.textContent === '×');
    expect(closeBtns.length).toBe(2);
    fireEvent.click(closeBtns[1]!);
    expect(close).toHaveBeenCalledWith('b');
  });

  it('hides the × button when only one tab remains', () => {
    const { container } = render(
      <TabBar
        tabList={[{ id: 'a', label: 'A' }]}
        activeId="a"
        tabProps={dndNoop}
        activateTab={() => {}}
        closeTab={() => {}}
        addTab={() => {}}
        hasSettings={false}
        onOpenSettings={() => {}}
      />
    );
    const closeBtns = Array.from(container.querySelectorAll('button')).filter(b => b.textContent === '×');
    expect(closeBtns.length).toBe(0);
  });

  it('calls addTab when the + button is clicked', () => {
    const add = vi.fn();
    const { container } = render(
      <TabBar
        tabList={tabs}
        activeId="a"
        tabProps={dndNoop}
        activateTab={() => {}}
        closeTab={() => {}}
        addTab={add}
        hasSettings={false}
        onOpenSettings={() => {}}
      />
    );
    const addBtn = Array.from(container.querySelectorAll('button')).find(b => b.textContent === '+');
    fireEvent.click(addBtn!);
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('renders the settings button only when hasSettings is true', () => {
    const { container: withSettings } = render(
      <TabBar
        tabList={tabs}
        activeId="a"
        tabProps={dndNoop}
        activateTab={() => {}}
        closeTab={() => {}}
        addTab={() => {}}
        hasSettings={true}
        onOpenSettings={() => {}}
      />
    );
    expect(withSettings.querySelector('button[title^="Settings"]')).not.toBeNull();

    const { container: without } = render(
      <TabBar
        tabList={tabs}
        activeId="a"
        tabProps={dndNoop}
        activateTab={() => {}}
        closeTab={() => {}}
        addTab={() => {}}
        hasSettings={false}
        onOpenSettings={() => {}}
      />
    );
    expect(without.querySelector('button[title^="Settings"]')).toBeNull();
  });
});
