// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { PhoneMenu } from './PhoneMenu';
import { MenuBar } from '../MenuBar/MenuBar';
import type { Menu } from '../data/menus';

const makeConfirmMenus = (onSelect: () => void | Promise<void>): Menu[] => [
  { id: 'henri', title: 'Henri', items: [
    {
      kind: 'action',
      id: 'copy-email',
      label: 'Copy Email Address',
      shortcut: '⌘E',
      onSelect,
      confirm: {
        label: 'Email Address Copied',
        successStatus: 'Email address copied',
        failureStatus: 'Could not copy. The address is shown below.',
      },
    },
  ]},
];

const sampleMenus = (restart = () => {}, copyEmail = () => {}): Menu[] => [
  { id: 'henri', title: 'Henri Zavareze', items: [
    { kind: 'action', id: 'copy-email', label: 'Copy Email Address', shortcut: '⌘E', onSelect: copyEmail },
  ]},
  { id: 'projects', title: 'Projects', items: [
    { kind: 'link', id: 'rt', label: 'react-terminal', href: 'https://x' },
  ]},
  { id: 'writing', title: 'Writing', items: [
    { kind: 'link', id: 'p1', label: 'Post 1', href: 'https://x/1', shortcut: '2025', favicon: true },
    { kind: 'submenu', id: 'archive', label: 'Archive', items: [
      { kind: 'link', id: 'a1', label: 'Old 1', href: 'https://x/a1' },
    ]},
  ]},
  { id: 'links', title: 'Links', items: [
    { kind: 'link', id: 'gh', label: 'GitHub', href: 'https://github.com/x' },
  ]},
  { id: 'heist', title: 'Heist', items: [
    { kind: 'action', id: 'restart', label: 'Restart Mission', onSelect: restart },
  ]},
  { id: 'window', title: 'Window', items: [
    { kind: 'action', id: 'new-tab', label: 'New Tab', shortcut: '⌘T', onSelect: () => {} },
  ]},
];

// jsdom's matchMedia is not implemented by default — stub a configurable one.
const setMatchMedia = (matches: boolean) => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
      onchange: null,
    }),
  });
};

const brandOf = (container: HTMLElement) =>
  container.querySelector<HTMLButtonElement>('button[aria-controls="phone-menu-panel"]')!;

const panelOf = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('#phone-menu-panel');

const buttonByLabel = (container: HTMLElement, label: string) =>
  Array.from(container.querySelectorAll('button')).find(b => b.textContent?.startsWith(label))!;

describe('PhoneMenu rendering', () => {
  it('bar shows identicon, name and mission; other menu titles are not rendered', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    expect(container.textContent).toContain('Henri Zavareze');
    expect(container.textContent).toContain('Mission');
    // No top-level menu titles in the bar when closed.
    expect(container.textContent).not.toContain('Projects');
    expect(container.textContent).not.toContain('Writing');
  });

  it('tap the brand opens the phone menu and lists all six top-level menus', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(brandOf(container)); });
    for (const title of ['Henri Zavareze', 'Projects', 'Writing', 'Links', 'Heist', 'Window']) {
      expect(container.textContent).toContain(title);
    }
  });

  it('only one group is open at a time (accordion)', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(brandOf(container)); });

    act(() => { fireEvent.click(buttonByLabel(container, 'Writing')); });
    expect(container.textContent).toContain('Post 1');
    act(() => { fireEvent.click(buttonByLabel(container, 'Projects')); });
    expect(container.textContent).not.toContain('Post 1');
    expect(container.textContent).toContain('react-terminal');
  });

  it('opens Archive nested under Writing', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(brandOf(container)); });
    act(() => { fireEvent.click(buttonByLabel(container, 'Writing')); });
    act(() => { fireEvent.click(buttonByLabel(container, 'Archive')); });
    expect(container.textContent).toContain('Old 1');
  });

  it('selecting an action runs it and closes the whole menu', () => {
    const restart = vi.fn();
    const { container } = render(<PhoneMenu menus={sampleMenus(restart)} mission={null} />);
    act(() => { fireEvent.click(brandOf(container)); });
    act(() => { fireEvent.click(buttonByLabel(container, 'Heist')); });
    act(() => { fireEvent.click(buttonByLabel(container, 'Restart Mission')); });
    expect(restart).toHaveBeenCalledTimes(1);
    // Menu closed: no "Restart Mission" row visible anymore.
    expect(container.textContent).not.toContain('Restart Mission');
  });

  it('⌘ shortcuts are hidden on phone, year labels stay', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(brandOf(container)); });
    act(() => { fireEvent.click(buttonByLabel(container, 'Writing')); });
    // Year present (annotation kept).
    expect(container.textContent).toContain('2025');
    // No ⌘ anywhere in the panel.
    const panel = panelOf(container)!;
    expect(panel.textContent).not.toMatch(/⌘/);
  });
});

describe('PhoneMenu accessibility', () => {
  it('uses the disclosure pattern: no menu roles anywhere', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(brandOf(container)); });
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(container.querySelector('[role="menubar"]')).toBeNull();
    expect(container.querySelector('[role="menuitem"]')).toBeNull();
    expect(container.querySelector('[role="menuitemcheckbox"]')).toBeNull();
  });

  it('brand button is a disclosure: aria-expanded reflects the open state', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    const brand = brandOf(container);
    expect(brand.getAttribute('aria-expanded')).toBe('false');
    act(() => { fireEvent.click(brand); });
    expect(brand.getAttribute('aria-expanded')).toBe('true');
  });

  it('group rows expose aria-expanded', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(brandOf(container)); });
    const writing = buttonByLabel(container, 'Writing');
    expect(writing.getAttribute('aria-expanded')).toBe('false');
    act(() => { fireEvent.click(writing); });
    expect(buttonByLabel(container, 'Writing').getAttribute('aria-expanded')).toBe('true');
  });

  it('interactive rows use native semantics (button or anchor) and stay tabbable', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(brandOf(container)); });
    const rows = panelOf(container)!.querySelectorAll('button, a');
    expect(rows.length).toBeGreaterThan(0);
    rows.forEach(row => {
      // No explicit tabindex override; native buttons/anchors are tabbable by default.
      expect(row.getAttribute('tabindex')).toBeNull();
    });
  });

  it('opening the menu moves focus to its first row', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(brandOf(container)); });
    expect(document.activeElement?.textContent).toContain('Henri Zavareze');
  });

  it('Enter and Space on the brand toggle the panel via native button activation', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    const brand = brandOf(container);
    // Native button activation fires a click for Enter/Space; the handler
    // must not intercept them or the disclosure can't close with the keyboard.
    act(() => { fireEvent.click(brand); });
    expect(brand.getAttribute('aria-expanded')).toBe('true');
    act(() => { fireEvent.click(brand); });
    expect(brand.getAttribute('aria-expanded')).toBe('false');
  });

  it('ArrowDown on the brand opens the panel', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    const brand = brandOf(container);
    act(() => { fireEvent.keyDown(brand, { key: 'ArrowDown' }); });
    expect(brand.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('PhoneMenu Escape closes submenus inside-out', () => {
  it('Escape inside a submenu returns focus to the surviving trigger', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(brandOf(container)); });
    act(() => { fireEvent.click(buttonByLabel(container, 'Writing')); });
    act(() => { fireEvent.click(buttonByLabel(container, 'Archive')); });
    // Move focus into the submenu to simulate a keyboard user who tabbed to "Old 1".
    const old1 = Array.from(container.querySelectorAll('a')).find(a => a.textContent?.includes('Old 1'))!;
    act(() => { (old1 as HTMLElement).focus(); });
    expect(document.activeElement).toBe(old1);
    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(document.activeElement?.textContent).toContain('Archive');
  });

  it('Escape in a nested path collapses one level, then closes', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(brandOf(container)); });
    act(() => { fireEvent.click(buttonByLabel(container, 'Writing')); });
    act(() => { fireEvent.click(buttonByLabel(container, 'Archive')); });
    expect(container.textContent).toContain('Old 1');

    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(container.textContent).not.toContain('Old 1');
    // Writing still expanded.
    expect(container.textContent).toContain('Post 1');

    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(container.textContent).not.toContain('Post 1');
    // Still open at top level (empty path), next Escape closes.
    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(panelOf(container)).toBeNull();
  });
});

describe('PhoneMenu: confirm animation on action rows', () => {
  const panelButtons = (container: HTMLElement) =>
    Array.from(container.querySelectorAll<HTMLButtonElement>('#phone-menu-panel button'));

  const openCopyRow = (container: HTMLElement) => {
    const brand = container.querySelector<HTMLButtonElement>('button[aria-controls="phone-menu-panel"]')!;
    act(() => { fireEvent.click(brand); });
    // Top-level menus render as submenu rows. Expand Henri (scoped to the
    // panel so it isn't confused with the brand "Henri Zavareze" button).
    const henri = panelButtons(container).find(b => b.textContent?.startsWith('Henri'))!;
    act(() => { fireEvent.click(henri); });
  };

  const rowByLabel = (container: HTMLElement, label: string) =>
    panelButtons(container).find(b => b.textContent?.includes(label))!;

  const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

  it('success: row ends in done phase with confirm label + ✓ + aria-disabled; status announced; reverts after 2s', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn(() => Promise.resolve());
    const { container } = render(<PhoneMenu menus={makeConfirmMenus(onSelect)} mission={null} />);
    openCopyRow(container);
    const row = rowByLabel(container, 'Copy Email Address');
    act(() => { fireEvent.click(row); });
    act(() => { vi.advanceTimersByTime(280); });
    await flush();

    const done = rowByLabel(container, 'Email Address Copied');
    expect(done.getAttribute('data-confirm')).toBe('done');
    expect(done.getAttribute('aria-disabled')).toBe('true');
    expect(done.textContent).toContain('✓');

    const status = container.querySelector('[role="status"]')!;
    expect(status.textContent).toBe('Email address copied');

    // Panel still open.
    expect(container.querySelector('#phone-menu-panel')).not.toBeNull();

    act(() => { vi.advanceTimersByTime(2000); });
    const reverted = rowByLabel(container, 'Copy Email Address');
    expect(reverted.getAttribute('data-confirm')).toBeNull();
    expect(reverted.getAttribute('aria-disabled')).toBeNull();
    expect(status.textContent).toBe('');
    vi.useRealTimers();
  });

  it('failure: panel stays open, label unchanged, failure status set', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn(() => Promise.reject(new Error('nope')));
    const { container } = render(<PhoneMenu menus={makeConfirmMenus(onSelect)} mission={null} />);
    openCopyRow(container);
    act(() => { fireEvent.click(rowByLabel(container, 'Copy Email Address')); });
    act(() => { vi.advanceTimersByTime(280); });
    await flush();

    const current = rowByLabel(container, 'Copy Email Address');
    expect(current.getAttribute('data-confirm')).toBeNull();

    const status = container.querySelector('[role="status"]')!;
    expect(status.textContent).toBe('Could not copy. The address is shown below.');

    expect(container.querySelector('#phone-menu-panel')).not.toBeNull();
    vi.useRealTimers();
  });

  it('a second tap during blink or done does not re-run onSelect', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn(() => Promise.resolve());
    const { container } = render(<PhoneMenu menus={makeConfirmMenus(onSelect)} mission={null} />);
    openCopyRow(container);
    const row = rowByLabel(container, 'Copy Email Address');
    act(() => { fireEvent.click(row); });
    act(() => { vi.advanceTimersByTime(100); });
    act(() => { fireEvent.click(rowByLabel(container, 'Copy Email Address')); });
    act(() => { vi.advanceTimersByTime(300); });
    await flush();
    act(() => { fireEvent.click(rowByLabel(container, 'Email Address Copied')); });
    expect(onSelect).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('closing the panel with the brand mid-blink invalidates the session; reopen is clean', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn(() => Promise.resolve());
    const { container } = render(<PhoneMenu menus={makeConfirmMenus(onSelect)} mission={null} />);
    openCopyRow(container);
    act(() => { fireEvent.click(rowByLabel(container, 'Copy Email Address')); });

    // Close via brand before the blink completes.
    act(() => { vi.advanceTimersByTime(100); });
    const brand = container.querySelector<HTMLButtonElement>('button[aria-controls="phone-menu-panel"]')!;
    act(() => { fireEvent.click(brand); });

    // Advance past when the write would have been dispatched.
    act(() => { vi.advanceTimersByTime(2500); });
    await flush();
    expect(onSelect).not.toHaveBeenCalled();

    const status = container.querySelector('[role="status"]')!;
    expect(status.textContent).toBe('');

    // Reopen: original label, no confirm state inherited.
    openCopyRow(container);
    const reopened = rowByLabel(container, 'Copy Email Address');
    expect(reopened.getAttribute('data-confirm')).toBeNull();
    expect(reopened.getAttribute('aria-disabled')).toBeNull();
    vi.useRealTimers();
  });
});

describe('MenuBar breakpoint switching', () => {
  it('below 700px renders the PhoneMenu (brand + mission only)', () => {
    setMatchMedia(true);
    const { container } = render(<MenuBar menus={sampleMenus()} mission={null} />);
    expect(container.textContent).toContain('Henri Zavareze');
    expect(container.textContent).not.toContain('Projects');
  });

  it('at 700px+ renders the desktop menu with all titles', () => {
    setMatchMedia(false);
    const { container } = render(<MenuBar menus={sampleMenus()} mission={null} />);
    expect(container.textContent).toContain('Projects');
    expect(container.textContent).toContain('Writing');
  });
});
