// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { MenuBar } from './MenuBar';
import type { Menu } from '../data/menus';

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

describe('MenuBar: confirm animation on action rows', () => {
  const makeConfirmMenus = (onSelect: () => void | Promise<void>): Menu[] => [
    {
      id: 'henri',
      title: 'Henri',
      items: [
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
      ],
    },
    {
      id: 'other',
      title: 'Other',
      items: [
        { kind: 'action', id: 'plain', label: 'Plain Action', onSelect: () => {} },
      ],
    },
  ];

  const openHenri = (container: HTMLElement) => {
    const titles = container.querySelectorAll('button[aria-haspopup="menu"]');
    act(() => { fireEvent.click(titles[0]); });
  };

  const rowByLabel = (container: HTMLElement, label: string) =>
    Array.from(container.querySelectorAll('button[role="menuitem"]'))
      .find(b => b.textContent?.includes(label))!;

  // Drain microtasks so awaited promise-chains in the click handler resolve.
  const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

  it('success: menu stays open, row blinks, then shows confirm label + ✓ + aria-disabled; reverts after 2s; status set', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn(() => Promise.resolve());
    const { container } = render(<MenuBar menus={makeConfirmMenus(onSelect)} mission={null} />);
    openHenri(container);
    const row = rowByLabel(container, 'Copy Email Address') as HTMLButtonElement;
    act(() => { fireEvent.click(row); });

    // Blink runs over 4 × 70ms = 280ms. Menu stays open throughout.
    act(() => { vi.advanceTimersByTime(70); });
    expect(rowByLabel(container, 'Copy Email Address').getAttribute('data-confirm')).toBe('blinkOn');
    act(() => { vi.advanceTimersByTime(140); });
    expect(rowByLabel(container, 'Copy Email Address').getAttribute('data-confirm')).toBe('blinkOn');
    // At 280ms the write runs; let the microtasks resolve, then flush state.
    act(() => { vi.advanceTimersByTime(70); });
    await flush();
    expect(onSelect).toHaveBeenCalledTimes(1);

    const done = rowByLabel(container, 'Email Address Copied');
    expect(done).toBeDefined();
    expect(done.getAttribute('data-confirm')).toBe('done');
    expect(done.getAttribute('aria-disabled')).toBe('true');
    expect(done.textContent).toContain('✓');

    const status = container.querySelector('[role="status"]')!;
    expect(status.textContent).toBe('Email address copied');

    // Menu still open throughout: Henri title still aria-expanded.
    const henriTitle = container.querySelectorAll('button[aria-haspopup="menu"]')[0];
    expect(henriTitle.getAttribute('aria-expanded')).toBe('true');

    // After 2s the row reverts to original label and shortcut; status clears.
    act(() => { vi.advanceTimersByTime(2000); });
    const reverted = rowByLabel(container, 'Copy Email Address');
    expect(reverted.getAttribute('data-confirm')).toBeNull();
    expect(reverted.getAttribute('aria-disabled')).toBeNull();
    expect(reverted.textContent).toContain('⌘E');
    expect(status.textContent).toBe('');
    vi.useRealTimers();
  });

  it('failure: menu stays open, label unchanged, failure status set', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn(() => Promise.reject(new Error('nope')));
    const { container } = render(<MenuBar menus={makeConfirmMenus(onSelect)} mission={null} />);
    openHenri(container);
    const row = rowByLabel(container, 'Copy Email Address') as HTMLButtonElement;
    act(() => { fireEvent.click(row); });

    act(() => { vi.advanceTimersByTime(280); });
    await flush();

    const current = rowByLabel(container, 'Copy Email Address');
    expect(current.getAttribute('data-confirm')).toBeNull();
    expect(current.textContent).toContain('Copy Email Address');
    expect(current.textContent).toContain('⌘E');

    const status = container.querySelector('[role="status"]')!;
    expect(status.textContent).toBe('Could not copy. The address is shown below.');

    const henriTitle = container.querySelectorAll('button[aria-haspopup="menu"]')[0];
    expect(henriTitle.getAttribute('aria-expanded')).toBe('true');
    vi.useRealTimers();
  });

  it('a second click during blink or done does not call onSelect again', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn(() => Promise.resolve());
    const { container } = render(<MenuBar menus={makeConfirmMenus(onSelect)} mission={null} />);
    openHenri(container);
    const row = rowByLabel(container, 'Copy Email Address') as HTMLButtonElement;
    act(() => { fireEvent.click(row); });
    // During blink.
    act(() => { vi.advanceTimersByTime(100); });
    act(() => { fireEvent.click(row); });
    // After done.
    act(() => { vi.advanceTimersByTime(300); });
    await flush();
    const doneRow = rowByLabel(container, 'Email Address Copied');
    act(() => { fireEvent.click(doneRow); });
    expect(onSelect).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('Escape during done closes the menu; reopening shows the original label', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn(() => Promise.resolve());
    const { container } = render(<MenuBar menus={makeConfirmMenus(onSelect)} mission={null} />);
    openHenri(container);
    const row = rowByLabel(container, 'Copy Email Address') as HTMLButtonElement;
    act(() => { fireEvent.click(row); });
    act(() => { vi.advanceTimersByTime(280); });
    await flush();
    // Done confirmed.
    expect(rowByLabel(container, 'Email Address Copied').getAttribute('data-confirm')).toBe('done');

    const nav = container.querySelector('nav')!;
    key(nav, 'Escape');

    // Menu closed; reopening shows original label.
    const henriTitle = container.querySelectorAll('button[aria-haspopup="menu"]')[0];
    expect(henriTitle.getAttribute('aria-expanded')).toBe('false');
    openHenri(container);
    const reopened = rowByLabel(container, 'Copy Email Address');
    expect(reopened.getAttribute('data-confirm')).toBeNull();
    expect(reopened.textContent).toContain('⌘E');
    vi.useRealTimers();
  });

  it('closing mid-blink invalidates the session: onSelect is skipped and reopen is clean', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn(() => Promise.resolve());
    const { container } = render(<MenuBar menus={makeConfirmMenus(onSelect)} mission={null} />);
    openHenri(container);
    act(() => { fireEvent.click(rowByLabel(container, 'Copy Email Address')); });
    // Close with Escape before the 280ms blink completes.
    act(() => { vi.advanceTimersByTime(100); });
    const nav = container.querySelector('nav')!;
    key(nav, 'Escape');

    // Advance well past when the write would have been dispatched.
    act(() => { vi.advanceTimersByTime(2500); });
    await flush();
    expect(onSelect).not.toHaveBeenCalled();

    // Status region stays empty; reopening the menu shows the original row.
    const status = container.querySelector('[role="status"]')!;
    expect(status.textContent).toBe('');
    openHenri(container);
    const reopened = rowByLabel(container, 'Copy Email Address');
    expect(reopened.getAttribute('data-confirm')).toBeNull();
    expect(reopened.getAttribute('aria-disabled')).toBeNull();
    expect(reopened.textContent).toContain('⌘E');
    vi.useRealTimers();
  });

  it('ArrowRight menu switch cancels a pending confirmation', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn(() => Promise.resolve());
    const { container } = render(<MenuBar menus={makeConfirmMenus(onSelect)} mission={null} />);
    openHenri(container);
    act(() => { fireEvent.click(rowByLabel(container, 'Copy Email Address')); });
    act(() => { vi.advanceTimersByTime(100); });

    // Switch to the sibling menu via ArrowRight while the blink is still running.
    const nav = container.querySelector('nav')!;
    key(nav, 'ArrowRight');

    act(() => { vi.advanceTimersByTime(2500); });
    await flush();
    expect(onSelect).not.toHaveBeenCalled();

    const status = container.querySelector('[role="status"]')!;
    expect(status.textContent).toBe('');

    // The sibling menu is open and unaffected.
    const other = container.querySelectorAll('button[aria-haspopup="menu"]')[1];
    expect(other.getAttribute('aria-expanded')).toBe('true');
    vi.useRealTimers();
  });
});
