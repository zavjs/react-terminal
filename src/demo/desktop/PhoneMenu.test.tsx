// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { PhoneMenu } from './PhoneMenu';
import { MenuBar } from './MenuBar';
import type { Menu } from './menus';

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
