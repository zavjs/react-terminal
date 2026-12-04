import { useEffect, useReducer, useRef } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { Menu, MenuItem } from './menus';
import { Identicon } from './Identicon';
import { MissionStatus } from './MissionStatus';
import {
  phoneMenuReducer,
  initialPhoneMenuState,
  type PhoneMenuAction,
} from './phoneMenuState';
import type { MissionProgress } from '../heist/mission';
import s from './PhoneMenu.module.css';

type Props = { menus: Menu[]; mission: MissionProgress | null };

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
};

// Native disclosure rows: a plain button/link/span per item kind, no menu
// roles. Screen readers announce the accordion the way it actually behaves:
// Tab moves between rows, Enter toggles a group, links follow their href.
const Row = ({ item, level, expanded, onActivate, onClose }: RowProps) => {
  if (item.kind === 'separator') {
    return <hr className={s.separator} />;
  }

  const levelClass = level === 1 ? s.lvl1 : level === 2 ? s.lvl2 : undefined;
  const className = [s.row, levelClass].filter(Boolean).join(' ');
  const mark = <span className={s.mark}>{renderMark(item)}</span>;
  const annotation = annotationOf(item);
  const ann = item.kind === 'submenu'
    ? <span className={s.annotation} aria-hidden>{expanded ? '▾' : '▸'}</span>
    : annotation ? <span className={s.annotation}>{annotation}</span> : null;

  if (item.kind === 'disabled') {
    return (
      <span
        className={className}
        aria-disabled
        data-item-id={item.id}
      >
        {mark}<span className={s.label}>{item.label}</span>{ann}
      </span>
    );
  }
  if (item.kind === 'link') {
    return (
      <a
        className={className}
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClose}
        data-item-id={item.id}
      >
        {mark}<span className={s.label}>{item.label}</span>{ann}
      </a>
    );
  }
  if (item.kind === 'submenu') {
    return (
      <button
        type="button"
        className={className}
        aria-expanded={expanded}
        onClick={onActivate}
        data-item-id={item.id}
      >
        {mark}<span className={s.label}>{item.label}</span>{ann}
      </button>
    );
  }
  // action | check
  return (
    <button
      type="button"
      className={className}
      aria-pressed={item.kind === 'check' ? item.checked : undefined}
      onClick={() => {
        if (item.kind === 'action') item.onSelect();
        else if (item.kind === 'check' && item.onSelect) item.onSelect();
        onClose();
      }}
      data-item-id={item.id}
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
  dispatch: (a: PhoneMenuAction) => void;
  onClose: () => void;
};

const RowList = ({ items, level, path, dispatch, onClose }: RowListProps) => {
  const openId = path[level] ?? null;
  return (
    <ul className={s.list}>
      {items.map(item => {
        const expanded = item.kind === 'submenu' && openId === item.id;
        return (
          <li key={item.id}>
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
          </li>
        );
      })}
    </ul>
  );
};

export const PhoneMenu = ({ menus, mission }: Props) => {
  const [state, dispatch] = useReducer(phoneMenuReducer, initialPhoneMenuState);
  const brandRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Carries the id of the row that should take focus after a collapse so the
  // keyboard user doesn't lose their position when Escape removes the focused
  // link under an expanded submenu.
  const focusAfterCollapseRef = useRef<string | null>(null);

  // Opening the panel moves focus to its first interactive row so Tab lands
  // inside it and screen readers announce the row immediately.
  useEffect(() => {
    if (!state.open) return;
    const first = menuRef.current?.querySelector<HTMLElement>(
      'button:not([aria-disabled="true"]), a[href]',
    );
    first?.focus();
  }, [state.open]);

  // Escape anywhere on the page collapses the current level, or closes the
  // whole panel and returns focus to the brand.
  useEffect(() => {
    if (!state.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (state.path.length > 0) {
        // Target id for the next render: the trigger whose panel is being
        // collapsed. The post-render effect below focuses that row.
        focusAfterCollapseRef.current = state.path[state.path.length - 1];
        dispatch({ type: 'collapseFrom', level: state.path.length - 1 });
      } else {
        dispatch({ type: 'close' });
        brandRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.open, state.path]);

  // After a collapse, focus the surviving trigger so the keyboard position is
  // kept. Runs on every path change; a null target is a no-op.
  useEffect(() => {
    const target = focusAfterCollapseRef.current;
    if (!target || !state.open) return;
    focusAfterCollapseRef.current = null;
    const el = menuRef.current?.querySelector<HTMLElement>(
      `[data-item-id="${CSS.escape(target)}"]`,
    );
    el?.focus();
  }, [state.path, state.open]);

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
    <nav aria-label="Site navigation">
      <div className={s.bar}>
        <button
          type="button"
          ref={brandRef}
          aria-expanded={state.open}
          aria-controls="phone-menu-panel"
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
          <div id="phone-menu-panel" className={s.menu} ref={menuRef}>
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
