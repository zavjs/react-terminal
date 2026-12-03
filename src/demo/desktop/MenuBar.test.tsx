// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { MenuBar } from './MenuBar';
import type { Menu } from './menus';

const makeMenus = (): Menu[] => [
  {
    id: 'writing',
    title: 'Writing',
    items: [
      { kind: 'link', id: 'p1', label: 'Post 1', href: 'https://x/1', shortcut: '2025' },
      { kind: 'link', id: 'p2', label: 'Post 2', href: 'https://x/2', shortcut: '2024' },
      {
        kind: 'submenu',
        id: 'archive',
        label: 'Archive',
        items: [
          { kind: 'link', id: 'a1', label: 'Old 1', href: 'https://x/a1' },
          { kind: 'link', id: 'a2', label: 'Old 2', href: 'https://x/a2' },
        ],
      },
    ],
  },
  { id: 'links', title: 'Links', items: [
    { kind: 'link', id: 'gh', label: 'GitHub', href: 'https://github.com/x' },
  ]},
];

const key = (nav: Element, k: string) =>
  act(() => { fireEvent.keyDown(nav, { key: k }); });

const openWritingAndFocusArchive = (nav: Element, container: HTMLElement) => {
  const titles = container.querySelectorAll('button[aria-haspopup="menu"]');
  act(() => { fireEvent.click(titles[0]); });
  // Focus walks: 0 → 1 → 2 (Archive).
  key(nav, 'ArrowDown');
  key(nav, 'ArrowDown');
  key(nav, 'ArrowDown');
};

describe('MenuBar: submenu keyboard navigation', () => {
  it('Enter on Archive opens the submenu and focuses its first post', () => {
    const { container } = render(<MenuBar menus={makeMenus()} mission={null} />);
    const nav = container.querySelector('nav')!;
    openWritingAndFocusArchive(nav, container);
    key(nav, 'Enter');
    expect(document.activeElement?.textContent).toContain('Old 1');
  });

  it('ArrowLeft inside submenu closes it and returns focus to the Archive trigger', () => {
    const { container } = render(<MenuBar menus={makeMenus()} mission={null} />);
    const nav = container.querySelector('nav')!;
    openWritingAndFocusArchive(nav, container);
    key(nav, 'Enter');
    key(nav, 'ArrowLeft');
    expect(document.activeElement?.textContent).toContain('Archive');
  });

  it('Escape inside submenu closes only the submenu, then a second Escape closes the menu', () => {
    const { container } = render(<MenuBar menus={makeMenus()} mission={null} />);
    const nav = container.querySelector('nav')!;
    openWritingAndFocusArchive(nav, container);
    key(nav, 'Enter');
    key(nav, 'Escape');
    const writingTitle = container.querySelectorAll('button[aria-haspopup="menu"]')[0];
    expect(writingTitle.getAttribute('aria-expanded')).toBe('true');
    key(nav, 'Escape');
    expect(writingTitle.getAttribute('aria-expanded')).toBe('false');
  });

  it('ArrowDown and ArrowUp move within the submenu', () => {
    const { container } = render(<MenuBar menus={makeMenus()} mission={null} />);
    const nav = container.querySelector('nav')!;
    openWritingAndFocusArchive(nav, container);
    key(nav, 'Enter');
    key(nav, 'ArrowDown');
    expect(document.activeElement?.textContent).toContain('Old 2');
    key(nav, 'ArrowUp');
    expect(document.activeElement?.textContent).toContain('Old 1');
  });
});

describe('MenuBar: submenu close-on-sibling-hover with grace period', () => {
  it('hovering a sibling row schedules a close that fires after the grace period', () => {
    vi.useFakeTimers();
    const { container } = render(<MenuBar menus={makeMenus()} mission={null} />);
    const nav = container.querySelector('nav')!;
    openWritingAndFocusArchive(nav, container);
    key(nav, 'Enter');
    expect(container.textContent).toContain('Old 1');

    const siblings = container.querySelectorAll('[role="menuitem"]');
    const post1 = Array.from(siblings).find(el => el.textContent?.includes('Post 1'))!;
    act(() => { fireEvent.mouseEnter(post1); });
    // Still open mid-grace: pointer could be sliding to the panel.
    expect(container.textContent).toContain('Old 1');
    act(() => { vi.advanceTimersByTime(300); });
    expect(container.textContent).not.toContain('Old 1');
    vi.useRealTimers();
  });

  it('entering the submenu panel before the grace timer fires cancels the close', () => {
    vi.useFakeTimers();
    const { container } = render(<MenuBar menus={makeMenus()} mission={null} />);
    const nav = container.querySelector('nav')!;
    openWritingAndFocusArchive(nav, container);
    key(nav, 'Enter');
    expect(container.textContent).toContain('Old 1');

    const siblings = container.querySelectorAll('[role="menuitem"]');
    const post1 = Array.from(siblings).find(el => el.textContent?.includes('Post 1'))!;
    act(() => { fireEvent.mouseEnter(post1); });

    // Pointer reaches the submenu panel during the grace window.
    const submenus = container.querySelectorAll('[role="menu"]');
    const subPanel = submenus[submenus.length - 1];
    act(() => { fireEvent.mouseEnter(subPanel); });
    act(() => { vi.advanceTimersByTime(400); });
    // Still visible: cancel won.
    expect(container.textContent).toContain('Old 1');
    vi.useRealTimers();
  });
});
