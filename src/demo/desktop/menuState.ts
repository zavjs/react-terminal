/** Mac OS 9 menu bar state. Pure reducer — no DOM, no browser APIs.
 *  Components turn `MenuState` into focus via a single effect. */

export type MenuState = {
  /** Top-level menu that is open, or null when the bar is closed. */
  openMenu: string | null;
  /** Id of the open submenu item inside `openMenu`. Null when no submenu. */
  openSub: string | null;
  /** Keyboard focus index into the current menu (or submenu when `openSub`
   *  is set). `-1` means "no keyboard focus yet" — a menu opened by click
   *  starts there; opening by keyboard sets it to 0. */
  focus: number;
};

export type MenuDirection = 'prev' | 'next' | 'first' | 'last';

export type MenuAction =
  | { type: 'toggle'; menuId: string }
  /** Hovering a title switches the open menu, but only while another menu is
   *  already open — plain hover never opens a menu. */
  | { type: 'hoverTitle'; menuId: string }
  | { type: 'openSub'; itemId: string; focusFirst?: boolean }
  | { type: 'closeSub' }
  | { type: 'close' }
  | { type: 'focusMove'; direction: MenuDirection; count: number }
  | { type: 'openFromBar'; menuId: string };

export const initialMenuState: MenuState = {
  openMenu: null,
  openSub: null,
  focus: -1,
};

const wrap = (index: number, count: number): number =>
  count <= 0 ? -1 : ((index % count) + count) % count;

export const menuReducer = (state: MenuState, action: MenuAction): MenuState => {
  switch (action.type) {
    case 'toggle': {
      if (state.openMenu === action.menuId) return initialMenuState;
      return { openMenu: action.menuId, openSub: null, focus: -1 };
    }

    case 'hoverTitle': {
      if (state.openMenu === null) return state;
      if (state.openMenu === action.menuId) return state;
      return { openMenu: action.menuId, openSub: null, focus: -1 };
    }

    case 'openFromBar': {
      return { openMenu: action.menuId, openSub: null, focus: 0 };
    }

    case 'openSub': {
      if (state.openMenu === null) return state;
      if (state.openSub === action.itemId) return state;
      return {
        ...state,
        openSub: action.itemId,
        focus: action.focusFirst ? 0 : state.focus,
      };
    }

    case 'closeSub': {
      if (state.openSub === null) return state;
      return { ...state, openSub: null };
    }

    case 'close': {
      if (state.openMenu === null && state.openSub === null && state.focus === -1) return state;
      return initialMenuState;
    }

    case 'focusMove': {
      if (state.openMenu === null || action.count <= 0) return state;
      let next: number;
      switch (action.direction) {
        case 'first': next = 0; break;
        case 'last':  next = action.count - 1; break;
        case 'prev':  next = wrap((state.focus < 0 ? 0 : state.focus) - 1, action.count); break;
        case 'next':  next = wrap((state.focus < 0 ? -1 : state.focus) + 1, action.count); break;
      }
      if (next === state.focus) return state;
      return { ...state, focus: next };
    }
  }
};
