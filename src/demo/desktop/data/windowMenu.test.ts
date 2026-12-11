import { describe, it, expect, vi } from 'vitest';
import { buildWindowMenu } from './windowMenu';
import type { TerminalLayout, TerminalHandle } from '../../../terminal';

const layout = (overrides?: Partial<TerminalLayout>): TerminalLayout => ({
  tabs: [
    { key: 'comms', label: 'irc #ops',           active: true,  visible: true, unread: false },
    { key: 'shell', label: 'operative@mainframe', active: false, visible: true, unread: true  },
  ],
  activeTab: 'comms',
  split: { direction: 'row', first: 'comms', second: 'shell', ratio: 0.5 },
  narrow: false,
  ...overrides,
});

const mockHandle = (): TerminalHandle => ({
  getLayout: vi.fn(),
  focusTab: vi.fn(() => true),
  newTab: vi.fn(() => 'tab-2'),
  closeTab: vi.fn(() => true),
  split: vi.fn(() => true),
  swap: vi.fn(() => true),
  unsplit: vi.fn(() => true),
  setRatio: vi.fn(() => true),
  run: vi.fn(async () => ({ status: 'ready' as const })),
});

describe('buildWindowMenu', () => {
  it('lists one item per tab with ⌘1, ⌘2, …', () => {
    const menu = buildWindowMenu(layout(), () => null);
    const tabItems = menu.items.filter(i => i.id.startsWith('tab:'));
    expect(tabItems.length).toBe(2);
    if (tabItems[0].kind === 'check') expect(tabItems[0].shortcut).toBe('⌘1');
    if (tabItems[1].kind === 'check') expect(tabItems[1].shortcut).toBe('⌘2');
  });

  it('checks the active tab', () => {
    const menu = buildWindowMenu(layout(), () => null);
    const comms = menu.items.find(i => i.id === 'tab:comms')!;
    const shell = menu.items.find(i => i.id === 'tab:shell')!;
    expect(comms.kind === 'check' && comms.checked).toBe(true);
    expect(shell.kind === 'check' && shell.checked).toBe(false);
  });

  it('appends "  •" to unread tab labels', () => {
    const menu = buildWindowMenu(layout(), () => null);
    const shell = menu.items.find(i => i.id === 'tab:shell')!;
    expect(shell.kind === 'check' && shell.label.endsWith('  •')).toBe(true);
  });

  it('checks Split Side by Side when direction is row', () => {
    const menu = buildWindowMenu(layout(), () => null);
    const row = menu.items.find(i => i.id === 'split-row')!;
    const col = menu.items.find(i => i.id === 'split-column')!;
    expect(row.kind === 'check' && row.checked).toBe(true);
    expect(col.kind === 'check' && col.checked).toBe(false);
  });

  it('Swap and Unsplit are disabled when there is no split', () => {
    const menu = buildWindowMenu(layout({ split: null }), () => null);
    const swap = menu.items.find(i => i.id === 'swap')!;
    const unsplit = menu.items.find(i => i.id === 'unsplit')!;
    expect(swap.kind).toBe('disabled');
    expect(unsplit.kind).toBe('disabled');
  });

  it('Swap and Unsplit are actions when a split exists', () => {
    const menu = buildWindowMenu(layout(), () => null);
    const swap = menu.items.find(i => i.id === 'swap')!;
    expect(swap.kind).toBe('action');
  });

  it('New Tab is always present with ⌘T', () => {
    const menu = buildWindowMenu(null, () => null);
    const newTab = menu.items.find(i => i.id === 'new-tab')!;
    expect(newTab.kind).toBe('action');
    expect(newTab.kind === 'action' && newTab.shortcut).toBe('⌘T');
  });

  it('item onSelect routes through the handle', () => {
    const handle = mockHandle();
    const menu = buildWindowMenu(layout(), () => handle);
    const shell = menu.items.find(i => i.id === 'tab:shell')!;
    if (shell.kind === 'check' && shell.onSelect) shell.onSelect();
    expect(handle.focusTab).toHaveBeenCalledWith('shell');

    const row = menu.items.find(i => i.id === 'split-row')!;
    if (row.kind === 'check' && row.onSelect) row.onSelect();
    expect(handle.split).toHaveBeenCalledWith('row');

    const swap = menu.items.find(i => i.id === 'swap')!;
    if (swap.kind === 'action') swap.onSelect();
    expect(handle.swap).toHaveBeenCalled();
  });

  it('is safe with null handle (onSelect becomes a no-op)', () => {
    const menu = buildWindowMenu(layout(), () => null);
    const shell = menu.items.find(i => i.id === 'tab:shell')!;
    expect(() => {
      if (shell.kind === 'check' && shell.onSelect) shell.onSelect();
    }).not.toThrow();
  });
});
