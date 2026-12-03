import type { TerminalLayout, TerminalHandle } from '../../terminal';
import type { Menu, MenuItem } from './menus';

const MAX_TAB_SHORTCUT = 9;

/** Build the Mac OS 9 "Window" menu from the latest terminal snapshot. Pure
 *  except for the `onSelect` closures, which delegate to the imperative
 *  handle. Safe when either argument is null (menu stays usable, commands
 *  become no-ops). */
export const buildWindowMenu = (
  layout: TerminalLayout | null,
  handle: TerminalHandle | null,
): Menu => {
  const items: MenuItem[] = [];

  if (layout) {
    layout.tabs.forEach((tab, i) => {
      items.push({
        kind: 'check',
        id: `tab:${tab.key}`,
        label: tab.unread ? `${tab.label}  •` : tab.label,
        shortcut: i < MAX_TAB_SHORTCUT ? `⌘${i + 1}` : undefined,
        checked: tab.active,
        onSelect: () => handle?.focusTab(tab.key),
      });
    });

    items.push({ kind: 'separator', id: 'sep-tabs' });

    items.push({
      kind: 'check',
      id: 'split-row',
      label: 'Split Side by Side',
      checked: layout.split?.direction === 'row',
      onSelect: () => handle?.split('row'),
    });
    items.push({
      kind: 'check',
      id: 'split-column',
      label: 'Split Top and Bottom',
      checked: layout.split?.direction === 'column',
      onSelect: () => handle?.split('column'),
    });

    if (layout.split) {
      items.push({
        kind: 'action',
        id: 'swap',
        label: 'Swap Panes',
        onSelect: () => handle?.swap(),
      });
      items.push({
        kind: 'action',
        id: 'unsplit',
        label: 'Unsplit',
        onSelect: () => handle?.unsplit(),
      });
    } else {
      items.push({ kind: 'disabled', id: 'swap', label: 'Swap Panes' });
      items.push({ kind: 'disabled', id: 'unsplit', label: 'Unsplit' });
    }

    items.push({ kind: 'separator', id: 'sep-split' });
  }

  items.push({
    kind: 'action',
    id: 'new-tab',
    label: 'New Tab',
    shortcut: '⌘T',
    onSelect: () => handle?.newTab(),
  });

  return { id: 'window', title: 'Window', items };
};
