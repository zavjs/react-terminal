/** Phone menu accordion state. Pure. Separate from `menuReducer` because the
 *  phone layout needs arbitrary-depth inline nesting (Writing > Archive >
 *  post), which would bloat the desktop state model with phone-only concerns. */

export type ConfirmPhase = 'blinkOff' | 'blinkOn' | 'done';

export type PhoneMenuState = {
  open: boolean;
  /** Ids of the row expanded at each nesting level. `path[0]` is the open
   *  top-level group, `path[1]` its open submenu, and so on. */
  path: string[];
  /** The action row currently blinking or showing its confirmation, plus the
   *  phase. Null when no confirm is in flight. Cleared on `close`. */
  confirm: { itemId: string; phase: ConfirmPhase } | null;
};

export type PhoneMenuAction =
  | { type: 'open' }
  | { type: 'close' }
  /** Expand `id` at `level`. Collapses any sibling at the same level and any
   *  deeper rows; toggling the already-open id collapses it. */
  | { type: 'toggleAt'; level: number; id: string }
  /** Drop everything at and below `level`, keeping shallower expansions. */
  | { type: 'collapseFrom'; level: number }
  /** Advance the confirm animation on an action row. Ignored when the panel
   *  is closed so a late timer tick can't resurrect a closed-panel confirm. */
  | { type: 'confirmPhase'; itemId: string; phase: ConfirmPhase }
  /** Clear the confirm. */
  | { type: 'confirmClear' };

export const initialPhoneMenuState: PhoneMenuState = { open: false, path: [], confirm: null };

export const phoneMenuReducer = (
  state: PhoneMenuState,
  action: PhoneMenuAction,
): PhoneMenuState => {
  switch (action.type) {
    case 'open':
      return state.open ? state : { open: true, path: [], confirm: null };

    case 'close':
      return state.open || state.path.length > 0 || state.confirm !== null
        ? initialPhoneMenuState
        : state;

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

    case 'confirmPhase': {
      if (!state.open) return state;
      const next = { itemId: action.itemId, phase: action.phase };
      if (
        state.confirm &&
        state.confirm.itemId === next.itemId &&
        state.confirm.phase === next.phase
      ) return state;
      return { ...state, confirm: next };
    }

    case 'confirmClear': {
      if (state.confirm === null) return state;
      return { ...state, confirm: null };
    }
  }
};
