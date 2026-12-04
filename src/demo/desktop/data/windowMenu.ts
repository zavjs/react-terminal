import type { TerminalLayout, TerminalHandle } from '../../../terminal';
import type { Menu, MenuItem } from './menus';

const MAX_TAB_SHORTCUT = 9;

/** Pulls the live handle at call time. Taking a getter rather than the handle
 *  itself keeps the menu build out of the React render path's refs — the ref
 *  is read when an item is actually selected. */
export type HandleGetter = () => TerminalHandle | null;

/** Build the Mac OS 9 "Window" menu from the latest terminal snapshot. Pure
 *  except for the `onSelect` closures, which delegate through the getter.
 *  Safe when either argument resolves to null. */
export const buildWindowMenu = (
  layout: TerminalLayout | null,
  getHandle: HandleGetter,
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
        onSelect: () => getHandle()?.focusTab(tab.key),
      });
    });

    items.push({ kind: 'separator', id: 'sep-tabs' });

    items.push({
      kind: 'check',
      id: 'split-row',
      label: 'Split Side by Side',
      checked: layout.split?.direction === 'row',
      onSelect: () => getHandle()?.split('row'),
    });
    items.push({
      kind: 'check',
      id: 'split-column',
      label: 'Split Top and Bottom',
      checked: layout.split?.direction === 'column',
      onSelect: () => getHandle()?.split('column'),
    });

    if (layout.split) {
      items.push({
        kind: 'action',
        id: 'swap',
        label: 'Swap Panes',
        onSelect: () => { getHandle()?.swap(); },
      });
      items.push({
        kind: 'action',
        id: 'unsplit',
        label: 'Unsplit',
        onSelect: () => { getHandle()?.unsplit(); },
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
    onSelect: () => { getHandle()?.newTab(); },
  });

  return { id: 'window', title: 'Window', items };
};
