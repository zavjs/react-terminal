// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { PhoneMenu, phoneReducerForTest, phoneInitialForTest, type PhoneStateForTest } from './PhoneMenu';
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

describe('phoneReducer', () => {
  it('open() opens the menu with an empty path', () => {
    const next = phoneReducerForTest(phoneInitialForTest, { type: 'open' });
    expect(next.open).toBe(true);
    expect(next.path).toEqual([]);
  });

  it('toggleAt(level=0, id) sets the path at level 0', () => {
    const next = phoneReducerForTest({ open: true, path: [] }, { type: 'toggleAt', level: 0, id: 'writing' });
    expect(next.path).toEqual(['writing']);
  });

  it('toggleAt replaces a sibling at the same level (only one open per level)', () => {
    const next = phoneReducerForTest({ open: true, path: ['writing'] }, { type: 'toggleAt', level: 0, id: 'projects' });
    expect(next.path).toEqual(['projects']);
  });

  it('toggleAt on the already-open id collapses it', () => {
    const next = phoneReducerForTest({ open: true, path: ['writing'] }, { type: 'toggleAt', level: 0, id: 'writing' });
    expect(next.path).toEqual([]);
  });

  it('nested toggleAt builds a path two levels deep', () => {
    let s: PhoneStateForTest = { open: true, path: [] };
    s = phoneReducerForTest(s, { type: 'toggleAt', level: 0, id: 'writing' });
    s = phoneReducerForTest(s, { type: 'toggleAt', level: 1, id: 'archive' });
    expect(s.path).toEqual(['writing', 'archive']);
  });

  it('collapseFrom(level) drops everything at and below that level', () => {
    const next = phoneReducerForTest({ open: true, path: ['writing', 'archive'] }, { type: 'collapseFrom', level: 1 });
    expect(next.path).toEqual(['writing']);
  });

  it('close() resets to initial', () => {
    const next = phoneReducerForTest({ open: true, path: ['writing', 'archive'] }, { type: 'close' });
    expect(next).toEqual(phoneInitialForTest);
  });
});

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
    const brand = container.querySelector('button[aria-haspopup="menu"]')!;
    act(() => { fireEvent.click(brand); });
    for (const title of ['Henri Zavareze', 'Projects', 'Writing', 'Links', 'Heist', 'Window']) {
      expect(container.textContent).toContain(title);
    }
  });

  it('only one group is open at a time (accordion)', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    const brand = container.querySelector('button[aria-haspopup="menu"]')!;
    act(() => { fireEvent.click(brand); });

    const findByLabel = (label: string) =>
      Array.from(container.querySelectorAll('button')).find(b => b.textContent?.startsWith(label))!;

    act(() => { fireEvent.click(findByLabel('Writing')); });
    expect(container.textContent).toContain('Post 1');
    act(() => { fireEvent.click(findByLabel('Projects')); });
    expect(container.textContent).not.toContain('Post 1');
    expect(container.textContent).toContain('react-terminal');
  });

  it('opens Archive nested under Writing', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(container.querySelector('button[aria-haspopup="menu"]')!); });
    const findByLabel = (label: string) =>
      Array.from(container.querySelectorAll('button')).find(b => b.textContent?.startsWith(label))!;
    act(() => { fireEvent.click(findByLabel('Writing')); });
    act(() => { fireEvent.click(findByLabel('Archive')); });
    expect(container.textContent).toContain('Old 1');
  });

  it('selecting an action runs it and closes the whole menu', () => {
    const restart = vi.fn();
    const { container } = render(<PhoneMenu menus={sampleMenus(restart)} mission={null} />);
    act(() => { fireEvent.click(container.querySelector('button[aria-haspopup="menu"]')!); });
    const findByLabel = (label: string) =>
      Array.from(container.querySelectorAll('button')).find(b => b.textContent?.startsWith(label))!;
    act(() => { fireEvent.click(findByLabel('Heist')); });
    act(() => { fireEvent.click(findByLabel('Restart Mission')); });
    expect(restart).toHaveBeenCalledTimes(1);
    // Menu closed: no "Restart Mission" row visible anymore.
    expect(container.textContent).not.toContain('Restart Mission');
  });

  it('⌘ shortcuts are hidden on phone, year labels stay', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(container.querySelector('button[aria-haspopup="menu"]')!); });
    const findByLabel = (label: string) =>
      Array.from(container.querySelectorAll('button')).find(b => b.textContent?.startsWith(label))!;
    act(() => { fireEvent.click(findByLabel('Writing')); });
    // Year present (annotation kept).
    expect(container.textContent).toContain('2025');
    // No ⌘ anywhere in the menu.
    const menu = container.querySelector('[role="menu"]')!;
    expect(menu.textContent).not.toMatch(/⌘/);
  });
});

describe('PhoneMenu keyboard accessibility', () => {
  it('rows render with tabIndex=0 so Tab can reach them', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(container.querySelector('button[aria-haspopup="menu"]')!); });
    const rows = container.querySelectorAll('[role="menu"] [role="menuitem"], [role="menu"] [role="menuitemcheckbox"]');
    expect(rows.length).toBeGreaterThan(0);
    rows.forEach(row => {
      if (row.getAttribute('aria-disabled') === 'true') return;
      expect(row.getAttribute('tabindex')).toBe('0');
    });
  });

  it('opening the menu moves focus to its first row', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(container.querySelector('button[aria-haspopup="menu"]')!); });
    expect(document.activeElement?.textContent).toContain('Henri Zavareze');
  });
});

describe('PhoneMenu Escape closes submenus inside-out', () => {
  it('Escape in a nested path collapses one level, then closes', () => {
    const { container } = render(<PhoneMenu menus={sampleMenus()} mission={null} />);
    act(() => { fireEvent.click(container.querySelector('button[aria-haspopup="menu"]')!); });
    const findByLabel = (label: string) =>
      Array.from(container.querySelectorAll('button')).find(b => b.textContent?.startsWith(label))!;
    act(() => { fireEvent.click(findByLabel('Writing')); });
    act(() => { fireEvent.click(findByLabel('Archive')); });
    expect(container.textContent).toContain('Old 1');

    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(container.textContent).not.toContain('Old 1');
    // Writing still expanded.
    expect(container.textContent).toContain('Post 1');

    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(container.textContent).not.toContain('Post 1');
    // Still open at top level (empty path), next Escape closes.
    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(container.querySelector('[role="menu"]')).toBeNull();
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
