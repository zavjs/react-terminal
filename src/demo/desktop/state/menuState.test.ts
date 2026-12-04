import { describe, it, expect } from 'vitest';
import { menuReducer, initialMenuState, type MenuState } from './menuState';

const open = (menuId = 'henri'): MenuState => ({
  openMenu: menuId, openSub: null, focus: -1, subFocus: -1, confirm: null,
});

describe('menuReducer: toggle', () => {
  it('opens the menu when none is open', () => {
    const next = menuReducer(initialMenuState, { type: 'toggle', menuId: 'henri' });
    expect(next.openMenu).toBe('henri');
    expect(next.focus).toBe(-1);
  });

  it('closes the menu when the same title is clicked again', () => {
    const next = menuReducer(open('henri'), { type: 'toggle', menuId: 'henri' });
    expect(next).toEqual(initialMenuState);
  });

  it('switches when a different title is clicked', () => {
    const next = menuReducer(open('henri'), { type: 'toggle', menuId: 'projects' });
    expect(next.openMenu).toBe('projects');
  });
});

describe('menuReducer: hoverTitle', () => {
  it('is a no-op when no menu is open', () => {
    const next = menuReducer(initialMenuState, { type: 'hoverTitle', menuId: 'henri' });
    expect(next).toBe(initialMenuState);
  });

  it('switches to the hovered title when another menu is open', () => {
    const next = menuReducer(open('henri'), { type: 'hoverTitle', menuId: 'projects' });
    expect(next.openMenu).toBe('projects');
    expect(next.openSub).toBeNull();
    expect(next.focus).toBe(-1);
  });

  it('is a no-op when hovering the already-open title', () => {
    const state = open('henri');
    expect(menuReducer(state, { type: 'hoverTitle', menuId: 'henri' })).toBe(state);
  });
});

describe('menuReducer: openFromBar', () => {
  it('opens a menu with focus on the first item', () => {
    const next = menuReducer(initialMenuState, { type: 'openFromBar', menuId: 'henri' });
    expect(next.openMenu).toBe('henri');
    expect(next.focus).toBe(0);
    expect(next.subFocus).toBe(-1);
  });
});

describe('menuReducer: openSub / closeSub', () => {
  it('openSub is a no-op when no menu is open', () => {
    const next = menuReducer(initialMenuState, { type: 'openSub', itemId: 'archive', triggerFocus: 0 });
    expect(next).toBe(initialMenuState);
  });

  it('openSub via hover preserves parent focus and leaves subFocus at -1', () => {
    const state: MenuState = { openMenu: 'writing', openSub: null, focus: 2, subFocus: -1, confirm: null };
    const next = menuReducer(state, { type: 'openSub', itemId: 'archive', triggerFocus: 2 });
    expect(next.openSub).toBe('archive');
    expect(next.focus).toBe(2);
    expect(next.subFocus).toBe(-1);
  });

  it('openSub with focusFirst (keyboard) pushes focus to the parent trigger and selects subFocus 0', () => {
    const state: MenuState = { openMenu: 'writing', openSub: null, focus: 3, subFocus: -1, confirm: null };
    const next = menuReducer(state, { type: 'openSub', itemId: 'archive', triggerFocus: 5, focusFirst: true });
    expect(next.focus).toBe(5);
    expect(next.subFocus).toBe(0);
  });

  it('closeSub clears the submenu and subFocus, leaving parent focus on the trigger', () => {
    const state: MenuState = { openMenu: 'writing', openSub: 'archive', focus: 5, subFocus: 2, confirm: null };
    const next = menuReducer(state, { type: 'closeSub' });
    expect(next.openSub).toBeNull();
    expect(next.subFocus).toBe(-1);
    expect(next.focus).toBe(5);
  });

  it('closeSub is a no-op when no submenu is open', () => {
    const state = open('writing');
    expect(menuReducer(state, { type: 'closeSub' })).toBe(state);
  });
});

describe('menuReducer: close', () => {
  it('returns to the initial state', () => {
    const state: MenuState = { openMenu: 'writing', openSub: 'archive', focus: 2, subFocus: 1, confirm: null };
    expect(menuReducer(state, { type: 'close' })).toEqual(initialMenuState);
  });

  it('is a no-op when already closed', () => {
    expect(menuReducer(initialMenuState, { type: 'close' })).toBe(initialMenuState);
  });
});

describe('menuReducer: focusMove', () => {
  const parent = (focus = -1): MenuState => ({ openMenu: 'henri', openSub: null, focus, subFocus: -1, confirm: null });
  const sub    = (subFocus = -1, focus = 5): MenuState => ({ openMenu: 'writing', openSub: 'archive', focus, subFocus, confirm: null });

  it('is a no-op when no menu is open', () => {
    const next = menuReducer(initialMenuState, { type: 'focusMove', direction: 'next', count: 5 });
    expect(next).toBe(initialMenuState);
  });

  it('is a no-op with count <= 0', () => {
    const state = parent();
    expect(menuReducer(state, { type: 'focusMove', direction: 'next', count: 0 })).toBe(state);
  });

  describe('parent menu (no submenu open)', () => {
    it('first and last jump to 0 and count-1', () => {
      expect(menuReducer(parent(), { type: 'focusMove', direction: 'first', count: 5 }).focus).toBe(0);
      expect(menuReducer(parent(), { type: 'focusMove', direction: 'last',  count: 5 }).focus).toBe(4);
    });
    it('next from -1 lands on 0', () => {
      expect(menuReducer(parent(-1), { type: 'focusMove', direction: 'next', count: 3 }).focus).toBe(0);
    });
    it('prev from -1 lands on count-1', () => {
      expect(menuReducer(parent(-1), { type: 'focusMove', direction: 'prev', count: 3 }).focus).toBe(2);
    });
    it('next wraps around the end', () => {
      expect(menuReducer(parent(2), { type: 'focusMove', direction: 'next', count: 3 }).focus).toBe(0);
    });
    it('prev wraps around the start', () => {
      expect(menuReducer(parent(0), { type: 'focusMove', direction: 'prev', count: 3 }).focus).toBe(2);
    });
  });

  describe('submenu (openSub set)', () => {
    it('focusMove targets subFocus, not focus', () => {
      const state = sub(-1, 7);
      const next = menuReducer(state, { type: 'focusMove', direction: 'next', count: 9 });
      expect(next.subFocus).toBe(0);
      expect(next.focus).toBe(7);
    });
    it('wraps subFocus around the end', () => {
      const next = menuReducer(sub(8, 5), { type: 'focusMove', direction: 'next', count: 9 });
      expect(next.subFocus).toBe(0);
    });
    it('first/last jump within the submenu', () => {
      expect(menuReducer(sub(), { type: 'focusMove', direction: 'first', count: 9 }).subFocus).toBe(0);
      expect(menuReducer(sub(), { type: 'focusMove', direction: 'last',  count: 9 }).subFocus).toBe(8);
    });
  });
});

describe('menuReducer: confirmPhase / confirmClear', () => {
  const opened = (): MenuState => ({ ...open('henri'), focus: 3 });

  it('confirmPhase sets the confirm to {itemId, phase} on an open menu', () => {
    const next = menuReducer(opened(), { type: 'confirmPhase', itemId: 'copy-email', phase: 'blinkOn' });
    expect(next.confirm).toEqual({ itemId: 'copy-email', phase: 'blinkOn' });
  });

  it('confirmPhase is a no-op when no menu is open (late timer tick)', () => {
    const next = menuReducer(initialMenuState, { type: 'confirmPhase', itemId: 'copy-email', phase: 'done' });
    expect(next).toBe(initialMenuState);
  });

  it('confirmPhase returns the same state when the confirm is already set to the same value', () => {
    const state: MenuState = { ...opened(), confirm: { itemId: 'copy-email', phase: 'done' } };
    expect(menuReducer(state, { type: 'confirmPhase', itemId: 'copy-email', phase: 'done' })).toBe(state);
  });

  it('confirmClear removes the confirm', () => {
    const state: MenuState = { ...opened(), confirm: { itemId: 'copy-email', phase: 'done' } };
    const next = menuReducer(state, { type: 'confirmClear' });
    expect(next.confirm).toBeNull();
  });

  it('confirmClear is a no-op when no confirm is set', () => {
    const state = opened();
    expect(menuReducer(state, { type: 'confirmClear' })).toBe(state);
  });

  it('close clears the confirm alongside focus state', () => {
    const state: MenuState = { ...opened(), confirm: { itemId: 'copy-email', phase: 'done' } };
    expect(menuReducer(state, { type: 'close' })).toEqual(initialMenuState);
  });

  it('toggle to the same menu closes and clears the confirm', () => {
    const state: MenuState = { ...opened(), confirm: { itemId: 'copy-email', phase: 'blinkOn' } };
    expect(menuReducer(state, { type: 'toggle', menuId: 'henri' })).toEqual(initialMenuState);
  });

  it('toggle to a different menu clears the confirm', () => {
    const state: MenuState = { ...opened(), confirm: { itemId: 'copy-email', phase: 'done' } };
    const next = menuReducer(state, { type: 'toggle', menuId: 'projects' });
    expect(next.openMenu).toBe('projects');
    expect(next.confirm).toBeNull();
  });

  it('hoverTitle to a different menu clears the confirm', () => {
    const state: MenuState = { ...opened(), confirm: { itemId: 'copy-email', phase: 'done' } };
    const next = menuReducer(state, { type: 'hoverTitle', menuId: 'projects' });
    expect(next.openMenu).toBe('projects');
    expect(next.confirm).toBeNull();
  });

  it('openFromBar clears the confirm', () => {
    const state: MenuState = { ...opened(), confirm: { itemId: 'copy-email', phase: 'done' } };
    const next = menuReducer(state, { type: 'openFromBar', menuId: 'projects' });
    expect(next.openMenu).toBe('projects');
    expect(next.confirm).toBeNull();
  });
});
