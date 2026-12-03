/** Mac OS 9 menu bar state. Pure reducer, no DOM, no browser APIs.
 *  Components turn `MenuState` into focus via a single effect. */

export type MenuState = {
  /** Top-level menu that is open, or null when the bar is closed. */
  openMenu: string | null;
  /** Id of the open submenu item inside `openMenu`. Null when no submenu. */
  openSub: string | null;
  /** Keyboard focus index into the parent menu's focusable items. `-1` means
   *  "no keyboard focus yet" (a menu opened by click starts there; opening by
   *  keyboard sets it to 0). Preserved while a submenu is open so Escape /
   *  ArrowLeft naturally return to the trigger row. */
  focus: number;
  /** Keyboard focus index into the submenu's focusable items. `-1` when the
   *  submenu is closed or opened by hover (nothing focused yet). */
  subFocus: number;
};

export type MenuDirection = 'prev' | 'next' | 'first' | 'last';

export type MenuAction =
  | { type: 'toggle'; menuId: string }
  /** Hovering a title switches the open menu, but only while another menu is
   *  already open; plain hover never opens a menu. */
  | { type: 'hoverTitle'; menuId: string }
  /** Opens a submenu whose trigger is at `triggerFocus` in the parent. When
   *  `focusFirst` is true (keyboard entry), the submenu's first item gets
   *  focus; otherwise (hover) focus stays on the trigger row. */
  | { type: 'openSub'; itemId: string; triggerFocus: number; focusFirst?: boolean }
  | { type: 'closeSub' }
  | { type: 'close' }
  /** Moves keyboard focus within the currently active list: the submenu
   *  when `openSub` is set, the parent menu otherwise. */
  | { type: 'focusMove'; direction: MenuDirection; count: number }
  | { type: 'openFromBar'; menuId: string };

export const initialMenuState: MenuState = {
  openMenu: null,
  openSub: null,
  focus: -1,
  subFocus: -1,
};

const wrap = (index: number, count: number): number =>
  count <= 0 ? -1 : ((index % count) + count) % count;

const stepFocus = (current: number, direction: MenuDirection, count: number): number => {
  switch (direction) {
    case 'first': return 0;
    case 'last':  return count - 1;
    case 'prev':  return wrap((current < 0 ? 0 : current) - 1, count);
    case 'next':  return wrap((current < 0 ? -1 : current) + 1, count);
  }
};

export const menuReducer = (state: MenuState, action: MenuAction): MenuState => {
  switch (action.type) {
    case 'toggle': {
      if (state.openMenu === action.menuId) return initialMenuState;
      return { openMenu: action.menuId, openSub: null, focus: -1, subFocus: -1 };
    }

    case 'hoverTitle': {
      if (state.openMenu === null) return state;
      if (state.openMenu === action.menuId) return state;
      return { openMenu: action.menuId, openSub: null, focus: -1, subFocus: -1 };
    }

    case 'openFromBar': {
      return { openMenu: action.menuId, openSub: null, focus: 0, subFocus: -1 };
    }

    case 'openSub': {
      if (state.openMenu === null) return state;
      const nextFocus = action.triggerFocus;
      const nextSubFocus = action.focusFirst ? 0 : -1;
      if (
        state.openSub === action.itemId &&
        state.focus === nextFocus &&
        state.subFocus === nextSubFocus
      ) return state;
      return { ...state, openSub: action.itemId, focus: nextFocus, subFocus: nextSubFocus };
    }

    case 'closeSub': {
      if (state.openSub === null) return state;
      return { ...state, openSub: null, subFocus: -1 };
    }

    case 'close': {
      if (
        state.openMenu === null &&
        state.openSub === null &&
        state.focus === -1 &&
        state.subFocus === -1
      ) return state;
      return initialMenuState;
    }

    case 'focusMove': {
      if (state.openMenu === null || action.count <= 0) return state;
      if (state.openSub !== null) {
        const next = stepFocus(state.subFocus, action.direction, action.count);
        if (next === state.subFocus) return state;
        return { ...state, subFocus: next };
      }
      const next = stepFocus(state.focus, action.direction, action.count);
      if (next === state.focus) return state;
      return { ...state, focus: next };
    }
  }
};
