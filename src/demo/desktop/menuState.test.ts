import { describe, it, expect } from 'vitest';
import { menuReducer, initialMenuState, type MenuState } from './menuState';

const open = (menuId = 'henri'): MenuState => ({ openMenu: menuId, openSub: null, focus: -1 });

describe('menuReducer: toggle', () => {
  it('opens the menu when none is open', () => {
    const next = menuReducer(initialMenuState, { type: 'toggle', menuId: 'henri' });
    expect(next.openMenu).toBe('henri');
    expect(next.focus).toBe(-1);
  });

  it('closes the menu when the same title is clicked again', () => {
    const state = open('henri');
    const next = menuReducer(state, { type: 'toggle', menuId: 'henri' });
    expect(next).toEqual(initialMenuState);
  });

  it('switches when a different title is clicked', () => {
    const state = open('henri');
    const next = menuReducer(state, { type: 'toggle', menuId: 'projects' });
    expect(next.openMenu).toBe('projects');
  });
});

describe('menuReducer: hoverTitle', () => {
  it('is a no-op when no menu is open', () => {
    const next = menuReducer(initialMenuState, { type: 'hoverTitle', menuId: 'henri' });
    expect(next).toBe(initialMenuState);
  });

  it('switches to the hovered title when another menu is open', () => {
    const state = open('henri');
    const next = menuReducer(state, { type: 'hoverTitle', menuId: 'projects' });
    expect(next.openMenu).toBe('projects');
    expect(next.openSub).toBeNull();
    expect(next.focus).toBe(-1);
  });

  it('is a no-op when hovering the already-open title', () => {
    const state = open('henri');
    const next = menuReducer(state, { type: 'hoverTitle', menuId: 'henri' });
    expect(next).toBe(state);
  });
});

describe('menuReducer: openFromBar', () => {
  it('opens a menu with focus on the first item', () => {
    const next = menuReducer(initialMenuState, { type: 'openFromBar', menuId: 'henri' });
    expect(next.openMenu).toBe('henri');
    expect(next.focus).toBe(0);
  });
});

describe('menuReducer: openSub / closeSub', () => {
  it('openSub is a no-op when no menu is open', () => {
    const next = menuReducer(initialMenuState, { type: 'openSub', itemId: 'archive' });
    expect(next).toBe(initialMenuState);
  });

  it('openSub stores the submenu id and keeps the menu open', () => {
    const state = open('writing');
    const next = menuReducer(state, { type: 'openSub', itemId: 'archive' });
    expect(next.openMenu).toBe('writing');
    expect(next.openSub).toBe('archive');
  });

  it('openSub with focusFirst resets focus to 0', () => {
    const state: MenuState = { openMenu: 'writing', openSub: null, focus: 3 };
    const next = menuReducer(state, { type: 'openSub', itemId: 'archive', focusFirst: true });
    expect(next.focus).toBe(0);
  });

  it('closeSub clears only the submenu, leaving the menu open', () => {
    const state: MenuState = { openMenu: 'writing', openSub: 'archive', focus: 2 };
    const next = menuReducer(state, { type: 'closeSub' });
    expect(next.openMenu).toBe('writing');
    expect(next.openSub).toBeNull();
  });

  it('closeSub is a no-op when no submenu is open', () => {
    const state = open('writing');
    expect(menuReducer(state, { type: 'closeSub' })).toBe(state);
  });
});

describe('menuReducer: close', () => {
  it('returns to the initial state', () => {
    const state: MenuState = { openMenu: 'writing', openSub: 'archive', focus: 2 };
    const next = menuReducer(state, { type: 'close' });
    expect(next).toEqual(initialMenuState);
  });

  it('is a no-op when already closed', () => {
    const next = menuReducer(initialMenuState, { type: 'close' });
    expect(next).toBe(initialMenuState);
  });
});

describe('menuReducer: focusMove', () => {
  const opened = (focus = -1): MenuState => ({ openMenu: 'henri', openSub: null, focus });

  it('is a no-op when no menu is open', () => {
    const next = menuReducer(initialMenuState, { type: 'focusMove', direction: 'next', count: 5 });
    expect(next).toBe(initialMenuState);
  });

  it('is a no-op with count <= 0', () => {
    const state = opened();
    const next = menuReducer(state, { type: 'focusMove', direction: 'next', count: 0 });
    expect(next).toBe(state);
  });

  it('first and last jump to 0 and count-1', () => {
    const state = opened();
    expect(menuReducer(state, { type: 'focusMove', direction: 'first', count: 5 }).focus).toBe(0);
    expect(menuReducer(state, { type: 'focusMove', direction: 'last', count: 5 }).focus).toBe(4);
  });

  it('next from -1 lands on 0', () => {
    const next = menuReducer(opened(-1), { type: 'focusMove', direction: 'next', count: 3 });
    expect(next.focus).toBe(0);
  });

  it('prev from -1 lands on 0 - 1 wrapping to count-1', () => {
    const next = menuReducer(opened(-1), { type: 'focusMove', direction: 'prev', count: 3 });
    expect(next.focus).toBe(2);
  });

  it('next wraps around the end', () => {
    const next = menuReducer(opened(2), { type: 'focusMove', direction: 'next', count: 3 });
    expect(next.focus).toBe(0);
  });

  it('prev wraps around the start', () => {
    const next = menuReducer(opened(0), { type: 'focusMove', direction: 'prev', count: 3 });
    expect(next.focus).toBe(2);
  });
});
