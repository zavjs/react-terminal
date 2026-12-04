// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { WindowChrome } from './WindowChrome';
import type { Tab } from '../../split/types';

const dndNoop = () => ({ draggable: false as const, onDragStart: () => {}, onDragEnd: () => {} });

const twoTabs: Tab[] = [
  { id: 'a', key: 'a', label: 'A' },
  { id: 'b', key: 'b', label: 'B', unread: true },
];

const emptyTabs = {
  enabled: false,
  list: [] as Tab[],
  activeId: '',
  activate: () => {},
  close: () => {},
  add: () => {},
  dndProps: dndNoop,
};

const enabledTabs = (list: Tab[], activeId = list[0]?.id ?? '', overrides: Partial<typeof emptyTabs> = {}) => ({
  ...emptyTabs,
  ...overrides,
  enabled: true,
  list,
  activeId,
});

const defaultProps = {
  preset: 'mac-modern' as const,
  tabs: emptyTabs,
  settings: { enabled: false, toggle: () => {} },
  narrow: false,
  className: 'wrap',
  style: {},
  onKeyDown: () => {},
  children: null,
};

describe('WindowChrome root', () => {
  it('sets data-chrome from the preset', () => {
    const { container } = render(<WindowChrome {...defaultProps} />);
    expect(container.querySelector('[data-part="window"]')?.getAttribute('data-chrome')).toBe('mac-modern');
  });

  it('accepts a preset', () => {
    const { container } = render(<WindowChrome {...defaultProps} preset="mac-classic" />);
    expect(container.querySelector('[data-part="window"]')?.getAttribute('data-chrome')).toBe('mac-classic');
  });

  it('applies forwarded className to the window', () => {
    const { container } = render(<WindowChrome {...defaultProps} className="my-window" />);
    const window = container.querySelector('[data-part="window"]')!;
    expect(window.className.split(' ')).toContain('my-window');
  });

  it('does not emit removed state attributes', () => {
    const { container } = render(
      <WindowChrome {...defaultProps} narrow tabs={enabledTabs(twoTabs)} />
    );
    const window = container.querySelector('[data-part="window"]')!;
    expect(window.hasAttribute('data-has-tabs')).toBe(false);
    expect(window.hasAttribute('data-narrow')).toBe(false);
  });
});

describe('WindowChrome controls', () => {
  it('renders the three decorative controls with data-control', () => {
    const { container } = render(<WindowChrome {...defaultProps} />);
    const controls = container.querySelectorAll('[data-part="control"]');
    expect(controls.length).toBe(3);
    expect(Array.from(controls).map(c => c.getAttribute('data-control'))).toEqual([
      'close', 'minimize', 'zoom',
    ]);
  });

  it('marks controls as decorative, aria-hidden and not focusable', () => {
    const { container } = render(<WindowChrome {...defaultProps} />);
    const controls = container.querySelectorAll('[data-part="control"]');
    controls.forEach(c => {
      expect(c.getAttribute('aria-hidden')).toBe('true');
      expect(c.tagName.toLowerCase()).toBe('span');
      expect(c.getAttribute('tabindex')).toBeNull();
    });
  });
});

describe('WindowChrome title', () => {
  it('renders the title "Terminal"', () => {
    const { container } = render(<WindowChrome {...defaultProps} />);
    expect(container.querySelector('[data-part="title"]')?.textContent).toBe('Terminal');
  });
});

describe('WindowChrome settings', () => {
  it('hides the gear when settings.enabled is false', () => {
    const { container } = render(<WindowChrome {...defaultProps} />);
    expect(container.querySelector('[data-part="settingsButton"]')).toBeNull();
  });

  it('shows the gear when settings.enabled is true', () => {
    const { container } = render(
      <WindowChrome {...defaultProps} settings={{ enabled: true, toggle: () => {} }} />
    );
    const btn = container.querySelector('[data-part="settingsButton"]');
    expect(btn).not.toBeNull();
    expect(btn!.getAttribute('aria-label')).toBe('Settings');
  });

  it('calls settings.toggle when the gear is clicked', () => {
    const toggle = vi.fn();
    const { container } = render(
      <WindowChrome {...defaultProps} settings={{ enabled: true, toggle }} />
    );
    fireEvent.click(container.querySelector('[data-part="settingsButton"]')!);
    expect(toggle).toHaveBeenCalledTimes(1);
  });
});

describe('WindowChrome tabs', () => {
  it('renders each tab as role="tab" with its label', () => {
    const { container } = render(
      <WindowChrome {...defaultProps} tabs={enabledTabs(twoTabs)} />
    );
    const tabs = container.querySelectorAll('[data-part="tab"]');
    expect(tabs.length).toBe(2);
    tabs.forEach(t => expect(t.getAttribute('role')).toBe('tab'));
    const labels = Array.from(tabs).map(el => el.textContent);
    expect(labels[0]).toContain('A');
    expect(labels[1]).toContain('B');
  });

  it('wraps tabs in role="tablist" with an accessible name', () => {
    const { container } = render(
      <WindowChrome {...defaultProps} tabs={enabledTabs(twoTabs)} />
    );
    const list = container.querySelector('[data-part="tabList"]')!;
    expect(list.getAttribute('role')).toBe('tablist');
    expect(list.getAttribute('aria-label')).toBe('Terminal sessions');
  });

  it('marks the active tab with data-active and aria-selected', () => {
    const { container } = render(
      <WindowChrome {...defaultProps} tabs={enabledTabs(twoTabs)} />
    );
    const tabs = container.querySelectorAll('[data-part="tab"]');
    expect(tabs[0].hasAttribute('data-active')).toBe(true);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].hasAttribute('data-active')).toBe(false);
  });

  it('marks unread tabs with data-unread', () => {
    const { container } = render(
      <WindowChrome {...defaultProps} tabs={enabledTabs(twoTabs)} />
    );
    const tabs = container.querySelectorAll('[data-part="tab"]');
    expect(tabs[1].hasAttribute('data-unread')).toBe(true);
    expect(tabs[0].hasAttribute('data-unread')).toBe(false);
  });

  it('does not emit data-visible on tabs', () => {
    const { container } = render(
      <WindowChrome {...defaultProps} tabs={enabledTabs(twoTabs)} />
    );
    const tabs = container.querySelectorAll('[data-part="tab"]');
    expect(tabs[0].hasAttribute('data-visible')).toBe(false);
    expect(tabs[1].hasAttribute('data-visible')).toBe(false);
  });

  it('places only the active tab in the tab order (roving tabindex)', () => {
    const { container } = render(
      <WindowChrome {...defaultProps} tabs={enabledTabs(twoTabs)} />
    );
    const tabs = container.querySelectorAll('[data-part="tab"]');
    expect(tabs[0].getAttribute('tabindex')).toBe('0');
    expect(tabs[1].getAttribute('tabindex')).toBe('-1');
  });

  it('activates a tab when clicked', () => {
    const activate = vi.fn();
    const { container } = render(
      <WindowChrome
        {...defaultProps}
        tabs={{ ...enabledTabs(twoTabs), activate }}
      />
    );
    fireEvent.click(container.querySelectorAll('[data-part="tab"]')[1]!);
    expect(activate).toHaveBeenCalledWith('b');
  });

  it('closes a tab when × is clicked if >1 tab', () => {
    const close = vi.fn();
    const { container } = render(
      <WindowChrome {...defaultProps} tabs={{ ...enabledTabs(twoTabs), close }} />
    );
    const closeBtns = Array.from(container.querySelectorAll('button')).filter(b => b.textContent === '×');
    expect(closeBtns.length).toBe(2);
    fireEvent.click(closeBtns[1]!);
    expect(close).toHaveBeenCalledWith('b');
  });

  it('hides × when only one tab remains', () => {
    const { container } = render(
      <WindowChrome
        {...defaultProps}
        tabs={enabledTabs([{ id: 'a', key: 'a', label: 'A' }])}
      />
    );
    const closeBtns = Array.from(container.querySelectorAll('button')).filter(b => b.textContent === '×');
    expect(closeBtns.length).toBe(0);
  });

  it('exposes + with an accessible label and invokes tabs.add', () => {
    const add = vi.fn();
    const { container } = render(
      <WindowChrome {...defaultProps} tabs={{ ...enabledTabs(twoTabs), add }} />
    );
    const plus = container.querySelector('[data-part="tabAdd"]') as HTMLButtonElement;
    expect(plus.getAttribute('aria-label')).toBe('New tab');
    fireEvent.click(plus);
    expect(add).toHaveBeenCalledTimes(1);
  });
});

describe('WindowChrome keyboard navigation', () => {
  const threeTabs: Tab[] = [
    { id: 'a', key: 'a', label: 'A' },
    { id: 'b', key: 'b', label: 'B' },
    { id: 'c', key: 'c', label: 'C' },
  ];

  it('ArrowRight moves focus to the next tab', () => {
    const { container } = render(
      <WindowChrome {...defaultProps} tabs={enabledTabs(threeTabs)} />
    );
    const list = container.querySelector('[data-part="tabList"]')!;
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    const tabs = container.querySelectorAll('[data-part="tab"]');
    expect(tabs[1].getAttribute('tabindex')).toBe('0');
    expect(tabs[0].getAttribute('tabindex')).toBe('-1');
  });

  it('ArrowLeft wraps to the last tab', () => {
    const { container } = render(
      <WindowChrome {...defaultProps} tabs={enabledTabs(threeTabs)} />
    );
    const list = container.querySelector('[data-part="tabList"]')!;
    fireEvent.keyDown(list, { key: 'ArrowLeft' });
    const tabs = container.querySelectorAll('[data-part="tab"]');
    expect(tabs[2].getAttribute('tabindex')).toBe('0');
  });

  it('Home jumps to the first, End to the last', () => {
    const { container } = render(
      <WindowChrome {...defaultProps} tabs={enabledTabs(threeTabs, 'b')} />
    );
    const list = container.querySelector('[data-part="tabList"]')!;
    fireEvent.keyDown(list, { key: 'End' });
    let tabs = container.querySelectorAll('[data-part="tab"]');
    expect(tabs[2].getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(list, { key: 'Home' });
    tabs = container.querySelectorAll('[data-part="tab"]');
    expect(tabs[0].getAttribute('tabindex')).toBe('0');
  });

  it('Enter activates the focused tab', () => {
    const activate = vi.fn();
    const { container } = render(
      <WindowChrome
        {...defaultProps}
        tabs={{ ...enabledTabs(threeTabs), activate }}
      />
    );
    const list = container.querySelector('[data-part="tabList"]')!;
    fireEvent.keyDown(list, { key: 'Enter' });
    expect(activate).toHaveBeenCalledWith('a');
  });

  it('Delete closes the focused tab when closable', () => {
    const close = vi.fn();
    const { container } = render(
      <WindowChrome {...defaultProps} tabs={{ ...enabledTabs(threeTabs), close }} />
    );
    const list = container.querySelector('[data-part="tabList"]')!;
    fireEvent.keyDown(list, { key: 'Delete' });
    expect(close).toHaveBeenCalledWith('a');
  });

  it('Delete does nothing when only one tab remains', () => {
    const close = vi.fn();
    const { container } = render(
      <WindowChrome
        {...defaultProps}
        tabs={{ ...enabledTabs([{ id: 'a', key: 'a', label: 'A' }]), close }}
      />
    );
    const list = container.querySelector('[data-part="tabList"]')!;
    fireEvent.keyDown(list, { key: 'Delete' });
    expect(close).not.toHaveBeenCalled();
  });
});

describe('WindowChrome none preset', () => {
  it('renders the title bar with tabs so the tab row works with no frame', () => {
    const { container } = render(
      <WindowChrome
        {...defaultProps}
        preset="none"
        tabs={enabledTabs([{ id: 'a', key: 'a', label: 'A' }])}
      />
    );
    expect(container.querySelector('[data-part="tabList"]')).not.toBeNull();
    expect(container.querySelector('[data-part="titleBar"]')).not.toBeNull();
  });

  it('renders no title bar when tabs are off', () => {
    const { container } = render(<WindowChrome {...defaultProps} preset="none" />);
    expect(container.querySelector('[data-part="titleBar"]')).toBeNull();
    expect(container.querySelector('[data-part="window"]')).not.toBeNull();
  });
});
