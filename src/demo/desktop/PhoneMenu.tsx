import { useEffect, useReducer, useRef } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { Menu, MenuItem } from './menus';
import { Identicon } from './Identicon';
import { MissionStatus } from './MissionStatus';
import type { MissionProgress } from '../heist/mission';
import s from './PhoneMenu.module.css';

type Props = { menus: Menu[]; mission: MissionProgress | null };

// Local accordion state. A path is a list of ids identifying the open row
// at each nesting level (level 0 = top-level menu, level 1 = submenu, ...).
type PhoneState = { open: boolean; path: string[] };
type PhoneAction =
  | { type: 'open' }
  | { type: 'close' }
  | { type: 'toggleAt'; level: number; id: string }
  | { type: 'collapseFrom'; level: number };

const initial: PhoneState = { open: false, path: [] };

const phoneReducer = (state: PhoneState, action: PhoneAction): PhoneState => {
  switch (action.type) {
    case 'open':  return state.open ? state : { open: true, path: [] };
    case 'close': return state.open || state.path.length > 0 ? initial : state;
    case 'toggleAt': {
      // Expanding a row collapses any deeper rows and any sibling at the
      // same level — only one open per level.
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

const renderMark = (item: MenuItem) => {
  if (item.kind === 'check' && item.checked) return '✓';
  if (item.kind === 'link' && item.favicon) return <Identicon size={12} background />;
  return null;
};

const annotationOf = (item: MenuItem): string | null => {
  // Hide ⌘ shortcuts on phones (no keyboard); keep non-shortcut annotations
  // like post years, which appear in `shortcut` by convention.
  if (!('shortcut' in item) || !item.shortcut) return null;
  if (item.shortcut.startsWith('⌘')) return null;
  return item.shortcut;
};

type RowProps = {
  item: MenuItem;
  level: number;
  expanded: boolean;
  onActivate: () => void;
  onClose: () => void;
  itemRef?: (el: HTMLElement | null) => void;
};

const Row = ({ item, level, expanded, onActivate, onClose, itemRef }: RowProps) => {
  if (item.kind === 'separator') {
    return <hr role="separator" className={s.separator} />;
  }

  const levelClass = level === 1 ? s.lvl1 : level === 2 ? s.lvl2 : undefined;
  const className = [s.row, levelClass].filter(Boolean).join(' ');
  const common = {
    role: item.kind === 'check' ? 'menuitemcheckbox' as const : 'menuitem' as const,
    className,
    'aria-disabled': item.kind === 'disabled' ? true : undefined,
    'aria-checked': item.kind === 'check' ? item.checked : undefined,
    'aria-expanded': item.kind === 'submenu' ? expanded : undefined,
  };
  const mark = <span className={s.mark}>{renderMark(item)}</span>;
  const annotation = annotationOf(item);
  const ann = item.kind === 'submenu'
    ? <span className={s.annotation}>{expanded ? '▾' : '▸'}</span>
    : annotation ? <span className={s.annotation}>{annotation}</span> : null;

  if (item.kind === 'disabled') {
    return (
      <span {...common} ref={itemRef as (el: HTMLSpanElement | null) => void} tabIndex={-1}>
        {mark}<span className={s.label}>{item.label}</span>{ann}
      </span>
    );
  }
  if (item.kind === 'link') {
    return (
      <a
        {...common}
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClose}
        tabIndex={0}
        ref={itemRef as (el: HTMLAnchorElement | null) => void}
      >
        {mark}<span className={s.label}>{item.label}</span>{ann}
      </a>
    );
  }
  if (item.kind === 'submenu') {
    return (
      <button
        type="button"
        {...common}
        onClick={onActivate}
        tabIndex={0}
        ref={itemRef as (el: HTMLButtonElement | null) => void}
      >
        {mark}<span className={s.label}>{item.label}</span>{ann}
      </button>
    );
  }
  // action | check
  return (
    <button
      type="button"
      {...common}
      onClick={() => {
        if (item.kind === 'action') item.onSelect();
        else if (item.kind === 'check' && item.onSelect) item.onSelect();
        onClose();
      }}
      tabIndex={0}
      ref={itemRef as (el: HTMLButtonElement | null) => void}
    >
      {mark}<span className={s.label}>{item.label}</span>{ann}
    </button>
  );
};

const topLevelAsMenuItem = (menu: Menu): MenuItem => ({
  kind: 'submenu',
  id: menu.id,
  label: menu.title,
  items: menu.items,
});

/** Render a row list recursively. Each row at `level` is drawn; if it is the
 *  group currently expanded at this level, its children render just below
 *  with the next level's indent. */
type RowListProps = {
  items: MenuItem[];
  level: number;
  path: string[];
  dispatch: (a: PhoneAction) => void;
  onClose: () => void;
};

const RowList = ({ items, level, path, dispatch, onClose }: RowListProps) => {
  const openId = path[level] ?? null;
  return (
    <>
      {items.map(item => {
        const expanded = item.kind === 'submenu' && openId === item.id;
        return (
          <div key={item.id}>
            <Row
              item={item}
              level={level}
              expanded={expanded}
              onActivate={() => dispatch({ type: 'toggleAt', level, id: item.id })}
              onClose={onClose}
            />
            {expanded && item.kind === 'submenu' && (
              <RowList
                items={item.items}
                level={level + 1}
                path={path}
                dispatch={dispatch}
                onClose={onClose}
              />
            )}
          </div>
        );
      })}
    </>
  );
};

export const PhoneMenu = ({ menus, mission }: Props) => {
  const [state, dispatch] = useReducer(phoneReducer, initial);
  const brandRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Opening the menu moves focus to its first row so Tab lands inside it and
  // screen readers announce the row immediately. Arrow-key traversal isn't
  // speced for phones; native Tab order handles the rest.
  useEffect(() => {
    if (!state.open) return;
    const first = menuRef.current?.querySelector<HTMLElement>(
      '[role="menuitem"]:not([aria-disabled="true"]), [role="menuitemcheckbox"]:not([aria-disabled="true"])',
    );
    first?.focus();
  }, [state.open]);

  // Escape anywhere on the page closes the menu and returns focus to the brand.
  useEffect(() => {
    if (!state.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (state.path.length > 0) {
        dispatch({ type: 'collapseFrom', level: state.path.length - 1 });
      } else {
        dispatch({ type: 'close' });
        brandRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.open, state.path.length]);

  const close = () => dispatch({ type: 'close' });

  const onBrandClick = () => dispatch(state.open ? { type: 'close' } : { type: 'open' });

  const onBrandKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
      e.preventDefault();
      dispatch({ type: 'open' });
    }
  };

  // Treat each top-level menu as a `submenu` row so the recursive renderer
  // can reuse the same expansion logic throughout the tree.
  const topLevelItems: MenuItem[] = menus.map(topLevelAsMenuItem);

  return (
    <nav aria-label="Menu bar">
      <div role="menubar" className={s.bar}>
        <button
          type="button"
          ref={brandRef}
          role="menuitem"
          aria-haspopup="menu"
          aria-expanded={state.open}
          className={s.brand}
          onClick={onBrandClick}
          onKeyDown={onBrandKeyDown}
        >
          <Identicon size={15} />
          <span>Henri Zavareze</span>
          <span className={s.brandCaret} aria-hidden>{state.open ? '▾' : '▸'}</span>
        </button>
        <MissionStatus progress={mission} className={s.mission} />
      </div>
      {state.open && (
        <>
          <button
            type="button"
            aria-label="Close menu"
            className={s.scrim}
            onClick={close}
          />
          <div role="menu" className={s.menu} ref={menuRef}>
            <RowList
              items={topLevelItems}
              level={0}
              path={state.path}
              dispatch={dispatch}
              onClose={close}
            />
          </div>
        </>
      )}
    </nav>
  );
};

export const phoneReducerForTest = phoneReducer;
export const phoneInitialForTest = initial;
export type PhoneStateForTest = PhoneState;
