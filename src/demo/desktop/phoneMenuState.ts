/** Phone menu accordion state. Pure. Separate from `menuReducer` because the
 *  phone layout needs arbitrary-depth inline nesting (Writing > Archive >
 *  post), which would bloat the desktop state model with phone-only concerns. */

export type PhoneMenuState = {
  open: boolean;
  /** Ids of the row expanded at each nesting level. `path[0]` is the open
   *  top-level group, `path[1]` its open submenu, and so on. */
  path: string[];
};

export type PhoneMenuAction =
  | { type: 'open' }
  | { type: 'close' }
  /** Expand `id` at `level`. Collapses any sibling at the same level and any
   *  deeper rows; toggling the already-open id collapses it. */
  | { type: 'toggleAt'; level: number; id: string }
  /** Drop everything at and below `level`, keeping shallower expansions. */
  | { type: 'collapseFrom'; level: number };

export const initialPhoneMenuState: PhoneMenuState = { open: false, path: [] };

export const phoneMenuReducer = (
  state: PhoneMenuState,
  action: PhoneMenuAction,
): PhoneMenuState => {
  switch (action.type) {
    case 'open':
      return state.open ? state : { open: true, path: [] };

    case 'close':
      return state.open || state.path.length > 0 ? initialPhoneMenuState : state;

    case 'toggleAt': {
      const current = state.path[action.level];
      if (current === action.id) {
        return { ...state, path: state.path.slice(0, action.level) };
      }
      return { ...state, path: [...state.path.slice(0, action.level), action.id] };
    }

    case 'collapseFrom': {
      if (state.path.length <= action.level) return state;
      return { ...state, path: state.path.slice(0, action.level) };
    }
  }
};
