import { describe, it, expect } from 'vitest';
import { buildMenus, MAX_RECENT_POSTS, type Menu, type MenuItem, type MenuPost } from './menus';
import { buildWindowMenu } from './windowMenu';
import type { TerminalLayout } from '../../../terminal';

const noop = () => {};

const defaultArgs = () => ({
  posts: [] as MenuPost[],
  copyEmail: noop,
  restart: noop,
});

const findMenu = (menus: Menu[], id: string) => menus.find(m => m.id === id)!;

describe('buildMenus: structure', () => {
  it('returns five menus in Mac OS 9 order', () => {
    const menus = buildMenus(defaultArgs());
    expect(menus.map(m => m.id)).toEqual(['henri', 'projects', 'writing', 'links', 'heist']);
  });

  it('appends the Window menu after Heist when supplied', () => {
    const windowMenu: Menu = { id: 'window', title: 'Window', items: [] };
    const menus = buildMenus({ ...defaultArgs(), windowMenu });
    expect(menus[menus.length - 1].id).toBe('window');
  });
});

describe('buildMenus: Henri', () => {
  it('has About (disabled), separator, Resume, Copy Email, Email (disabled)', () => {
    const henri = findMenu(buildMenus(defaultArgs()), 'henri');
    const ids = henri.items.map(i => i.id);
    expect(ids).toEqual(['about', 'sep-1', 'resume', 'copy-email', 'email-readonly']);
  });

  it('Copy Email carries ⌘E and a confirm with label + status strings; the row label itself does not flip', () => {
    const henri = findMenu(buildMenus(defaultArgs()), 'henri');
    const item = henri.items.find(i => i.id === 'copy-email')!;
    expect(item.kind).toBe('action');
    if (item.kind !== 'action') return;
    expect(item.label).toBe('Copy Email Address');
    expect(item.shortcut).toBe('⌘E');
    expect(item.confirm).toEqual({
      label: 'Email Address Copied',
      successStatus: 'Email address copied',
      failureStatus: 'Could not copy. The address is shown below.',
    });
  });

  it('no other action item declares a confirm', () => {
    const walk = (items: readonly MenuItem[]): MenuItem[] => {
      const out: MenuItem[] = [];
      for (const item of items) {
        out.push(item);
        if (item.kind === 'submenu') out.push(...walk(item.items));
      }
      return out;
    };
    const actions = buildMenus(defaultArgs())
      .flatMap(m => walk(m.items))
      .filter((it): it is Extract<MenuItem, { kind: 'action' }> => it.kind === 'action');
    const withConfirm = actions.filter(a => a.confirm);
    expect(withConfirm.map(a => a.id)).toEqual(['copy-email']);
  });

  it('⌘R and ⌘E shortcut labels are present', () => {
    const henri = findMenu(buildMenus(defaultArgs()), 'henri');
    const resume = henri.items.find(i => i.id === 'resume')!;
    const copy = henri.items.find(i => i.id === 'copy-email')!;
    expect('shortcut' in resume ? resume.shortcut : '').toBe('⌘R');
    expect('shortcut' in copy ? copy.shortcut : '').toBe('⌘E');
  });
});

describe('buildMenus: Projects', () => {
  it('marks The Heist as checked', () => {
    const projects = findMenu(buildMenus(defaultArgs()), 'projects');
    const heist = projects.items.find(i => i.id === 'heist')!;
    expect(heist.kind).toBe('check');
    expect(heist.kind === 'check' ? heist.checked : false).toBe(true);
  });

  it('does not define its own ⌘1..⌘3 shortcuts (reserved for the Window tab switcher)', () => {
    const projects = findMenu(buildMenus(defaultArgs()), 'projects');
    projects.items.forEach(item => {
      if ('shortcut' in item && item.shortcut) {
        expect(item.shortcut.startsWith('⌘')).toBe(false);
      }
    });
  });
});

describe('buildMenus: no shortcut appears twice across all menus', () => {
  const walk = (items: readonly MenuItem[]): string[] => {
    const out: string[] = [];
    for (const item of items) {
      if ('shortcut' in item && item.shortcut) out.push(item.shortcut);
      if (item.kind === 'submenu') out.push(...walk(item.items));
    }
    return out;
  };

  const layout = (tabs: number): TerminalLayout => ({
    tabs: Array.from({ length: tabs }, (_, i) => ({
      key: `t${i}`, label: `Tab ${i}`, active: i === 0, visible: true, unread: false,
    })),
    activeTab: 't0',
    split: null,
    narrow: false,
  });

  it('with a Window menu listing several tabs, every ⌘-shortcut is unique', () => {
    const windowMenu = buildWindowMenu(layout(4), () => null);
    const menus = buildMenus({ ...defaultArgs(), windowMenu });
    const shortcuts = menus.flatMap(m => walk(m.items)).filter(s => s.startsWith('⌘'));
    const dupes = shortcuts.filter((s, i) => shortcuts.indexOf(s) !== i);
    expect(dupes).toEqual([]);
  });
});

describe('buildMenus: Writing', () => {
  it('contains only All Posts… when there are no posts', () => {
    const writing = findMenu(buildMenus(defaultArgs()), 'writing');
    expect(writing.items.map(i => i.id)).toEqual(['all-posts']);
  });

  it('with 14 posts, lists the five newest and hides the rest in Archive ▸ (no All Posts…)', () => {
    const posts: MenuPost[] = Array.from({ length: 14 }, (_, i) => ({
      title: `Post ${i}`,
      url: `https://example.test/${i}`,
      year: '2026',
    }));
    const writing = findMenu(buildMenus({ ...defaultArgs(), posts }), 'writing');
    const links = writing.items.filter(i => i.kind === 'link' && i.id.startsWith('recent:'));
    expect(links.length).toBe(MAX_RECENT_POSTS);
    const archive = writing.items.find(i => i.id === 'archive');
    expect(archive).toBeDefined();
    expect(archive && archive.kind === 'submenu' ? archive.items.length : 0).toBe(9);
    // All Posts… is deduplicated: Archive covers the same ground.
    expect(writing.items.find(i => i.id === 'all-posts')).toBeUndefined();
  });

  it('with fewer than 5 posts, lists them all, no Archive, no All Posts…', () => {
    const posts: MenuPost[] = [
      { title: 'A', url: 'https://x/a', year: '2025' },
      { title: 'B', url: 'https://x/b', year: '2024' },
    ];
    const writing = findMenu(buildMenus({ ...defaultArgs(), posts }), 'writing');
    expect(writing.items.filter(i => i.kind === 'link' && i.id.startsWith('recent:')).length).toBe(2);
    expect(writing.items.find(i => i.id === 'archive')).toBeUndefined();
    expect(writing.items.find(i => i.id === 'all-posts')).toBeUndefined();
  });

  it('post items carry year in the shortcut column and are favicon-flagged', () => {
    const posts: MenuPost[] = [{ title: 'A', url: 'https://x/a', year: '2024' }];
    const writing = findMenu(buildMenus({ ...defaultArgs(), posts }), 'writing');
    const first = writing.items[0];
    expect(first.kind).toBe('link');
    if (first.kind === 'link') {
      expect(first.shortcut).toBe('2024');
      expect(first.favicon).toBe(true);
    }
  });
});

describe('buildMenus: Links', () => {
  it('lists GitHub, LinkedIn, site in order', () => {
    const links = findMenu(buildMenus(defaultArgs()), 'links');
    expect(links.items.map(i => i.id)).toEqual(['github', 'linkedin', 'sep-1', 'site']);
  });
});

describe('buildMenus: Heist', () => {
  it('has Watch Replay, Restart Mission, separator, How It Was Built in order', () => {
    const heist = findMenu(buildMenus(defaultArgs()), 'heist');
    expect(heist.items.map(i => i.id)).toEqual(['replay', 'restart', 'sep-1', 'how-built']);
  });

  it('Watch Replay stays disabled when no watch handler is supplied', () => {
    const heist = findMenu(buildMenus(defaultArgs()), 'heist');
    const replay = heist.items.find(i => i.id === 'replay')!;
    expect(replay.kind).toBe('disabled');
  });

  it('Watch Replay becomes an action and fires the handler when supplied', () => {
    let called = 0;
    const heist = findMenu(
      buildMenus({ ...defaultArgs(), watch: () => { called++; } }),
      'heist',
    );
    const replay = heist.items.find(i => i.id === 'replay')!;
    expect(replay.kind).toBe('action');
    if (replay.kind === 'action') replay.onSelect();
    expect(called).toBe(1);
  });

  it('Restart Mission calls the supplied handler', () => {
    let called = 0;
    const heist = findMenu(buildMenus({ ...defaultArgs(), restart: () => { called++; } }), 'heist');
    const restart = heist.items.find(i => i.id === 'restart')!;
    expect(restart.kind).toBe('action');
    if (restart.kind === 'action') restart.onSelect();
    expect(called).toBe(1);
  });
});
