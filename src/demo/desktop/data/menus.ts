/** Menu bar content as plain data. Pure. Lives in the demo. Placeholders
 *  are named constants so swapping them later is a one-line change. */

export type MenuPost = { title: string; url: string; year: string };

/** Final resume PDF URL. Replace when the file ships. */
export const RESUME_PDF_URL = '#'; // TODO: paste the hosted URL
/** Final Pixel Avatar Animator URL. Replace when the project ships. */
export const PIXEL_AVATAR_URL = '#'; // TODO: paste the project URL

export const AUTHOR_EMAIL = 'henri.zavareze@gmail.com';
export const GITHUB_URL = 'https://github.com/zavjs';
export const LINKEDIN_URL = 'https://linkedin.com/in/henrizav/';
export const SITE_URL = 'https://zavjs.github.io';
export const REACT_TERMINAL_URL = 'https://github.com/zavjs/react-terminal';

export const MAX_RECENT_POSTS = 5;

export type MenuItem =
  | { kind: 'link'; id: string; label: string; href: string; shortcut?: string; favicon?: boolean }
  | {
      kind: 'action';
      id: string;
      label: string;
      shortcut?: string;
      onSelect: () => void | Promise<void>;
      /** Keep the menu open, blink the row, and show this confirmation when
       *  onSelect resolves. A rejected promise clears the blink without
       *  showing the confirm label. `successStatus` and `failureStatus` feed
       *  the live-region announcement so the message isn't hard-coded in
       *  the menu components. */
      confirm?: { label: string; successStatus: string; failureStatus: string };
    }
  | { kind: 'check'; id: string; label: string; shortcut?: string; checked: boolean; onSelect?: () => void }
  | { kind: 'disabled'; id: string; label: string; shortcut?: string }
  | { kind: 'submenu'; id: string; label: string; items: MenuItem[] }
  | { kind: 'separator'; id: string };

export type Menu = { id: string; title: string; items: MenuItem[] };

type BuildArgs = {
  posts: MenuPost[];
  copyEmail: () => void | Promise<void>;
  restart: () => void;
  /** Kick off the scripted mission replay. Supplied by the host alongside
   *  the terminal handle. When omitted, the Watch Replay row stays
   *  disabled — the menu can be built before the terminal is ready. */
  watch?: () => void;
  /** Optional Window menu built from the TerminalLayout snapshot. */
  windowMenu?: Menu;
};

const sep = (id: string): MenuItem => ({ kind: 'separator', id });

const postItem = (post: MenuPost, idPrefix: string): MenuItem => ({
  kind: 'link',
  id: `${idPrefix}:${post.url}`,
  label: post.title,
  href: post.url,
  shortcut: post.year,
  favicon: true,
});

const buildHenri = ({ copyEmail }: BuildArgs): Menu => ({
  id: 'henri',
  title: 'Henri Zavareze',
  items: [
    { kind: 'disabled', id: 'about', label: 'About Henri Zavareze…' },
    sep('sep-1'),
    { kind: 'link', id: 'resume', label: 'Resume (PDF)', href: RESUME_PDF_URL, shortcut: '⌘R' },
    {
      kind: 'action',
      id: 'copy-email',
      label: 'Copy Email Address',
      shortcut: '⌘E',
      onSelect: copyEmail,
      confirm: {
        label: 'Email Address Copied',
        successStatus: 'Email address copied',
        failureStatus: 'Could not copy. The address is shown below.',
      },
    },
    { kind: 'disabled', id: 'email-readonly', label: AUTHOR_EMAIL },
  ],
});

// Kept but unused while the Projects menu is hidden. Underscore prefix lets
// the eslint rule leave it alone; drop the prefix when restoring the entry.
const _buildProjects = (): Menu => ({
  id: 'projects',
  title: 'Projects',
  // Shortcuts omitted: ⌘1..⌘9 are reserved for the Window menu's tab switcher,
  // so a Mac would never show them twice.
  items: [
    { kind: 'link', id: 'react-terminal', label: 'react-terminal', href: REACT_TERMINAL_URL },
    { kind: 'link', id: 'pixel-avatar', label: 'Pixel Avatar Animator', href: PIXEL_AVATAR_URL },
    { kind: 'check', id: 'heist', label: 'The Heist', checked: true },
    sep('sep-1'),
    { kind: 'link', id: 'all-projects', label: 'All Projects on GitHub…', href: GITHUB_URL },
  ],
});

const buildWriting = ({ posts }: BuildArgs): Menu => {
  const recent = posts.slice(0, MAX_RECENT_POSTS);
  const older = posts.slice(MAX_RECENT_POSTS);
  const items: MenuItem[] = recent.map(p => postItem(p, 'recent'));

  if (older.length > 0) {
    items.push({
      kind: 'submenu',
      id: 'archive',
      label: 'Archive',
      items: older.map(p => postItem(p, 'archive')),
    });
  }

  // "All Posts…" dropped: Archive already lists every older post as a direct
  // link, so a bare link to the site index was redundant. Users reach the
  // site from the Links menu.
  if (items.length === 0) {
    items.push({ kind: 'link', id: 'all-posts', label: 'All Posts…', href: SITE_URL });
  }

  return { id: 'writing', title: 'Writing', items };
};

const buildLinks = (): Menu => ({
  id: 'links',
  title: 'Links',
  items: [
    { kind: 'link', id: 'github', label: 'GitHub', href: GITHUB_URL, shortcut: '⌘G' },
    { kind: 'link', id: 'linkedin', label: 'LinkedIn', href: LINKEDIN_URL, shortcut: '⌘L' },
    sep('sep-1'),
    { kind: 'link', id: 'site', label: 'zavjs.github.io', href: SITE_URL },
  ],
});

const buildHeist = ({ restart, watch }: BuildArgs): Menu => ({
  id: 'heist',
  title: 'Heist',
  items: [
    watch
      ? { kind: 'action', id: 'replay', label: 'Watch Replay (0:25)', shortcut: '⌘P', onSelect: watch }
      : { kind: 'disabled', id: 'replay', label: 'Watch Replay (0:25)', shortcut: '⌘P' },
    { kind: 'action', id: 'restart', label: 'Restart Mission', shortcut: '⌘N', onSelect: restart },
    sep('sep-1'),
    { kind: 'link', id: 'how-built', label: 'How It Was Built…', href: REACT_TERMINAL_URL },
  ],
});

/** Build the menu bar. Pure. Ordering: Henri · Writing · Links · Heist ·
 *  Window (when supplied).
 *
 *  Projects is temporarily hidden: the two linked projects still point at
 *  `#` placeholders. `buildProjects` is kept in the file (and the `projects`
 *  menu id reserved) so restoring the entry is a one-line change. */
export const buildMenus = (args: BuildArgs): Menu[] => {
  const menus = [
    buildHenri(args),
    buildWriting(args),
    buildLinks(),
    buildHeist(args),
  ];
  if (args.windowMenu) menus.push(args.windowMenu);
  return menus;
};
