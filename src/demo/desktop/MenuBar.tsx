import { useReducer, useEffect, useRef, useCallback } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react';
import { menuReducer, initialMenuState, type MenuState, type MenuAction } from './menuState';
import type { Menu, MenuItem } from './menus';
import { Identicon } from './Identicon';
import { Clock } from './Clock';
import { MissionStatus } from './MissionStatus';
import type { MissionProgress } from '../heist/mission';
import s from './MenuBar.module.css';

type Props = { menus: Menu[]; mission: MissionProgress | null };

const isFocusable = (item: MenuItem): boolean =>
  item.kind !== 'separator' && item.kind !== 'disabled';

const focusableIndices = (items: MenuItem[]): number[] =>
  items.map((it, i) => (isFocusable(it) ? i : -1)).filter(i => i >= 0);

const neighborMenu = (menus: Menu[], currentId: string, delta: 1 | -1): string => {
  const idx = menus.findIndex(m => m.id === currentId);
  if (idx < 0) return currentId;
  const n = menus.length;
  return menus[(idx + delta + n) % n].id;
};

type ItemRowProps = {
  item: MenuItem;
  focused: boolean;
  openSub: string | null;
  onDispatch: (action: MenuAction) => void;
  onClose: () => void;
  itemRef: (el: HTMLElement | null) => void;
};

const ItemRow = ({ item, focused, openSub, onDispatch, onClose, itemRef }: ItemRowProps) => {
  if (item.kind === 'separator') {
    return <hr role="separator" className={s.separator} />;
  }

  const common = {
    role: item.kind === 'check' ? 'menuitemcheckbox' as const : 'menuitem' as const,
    className: s.item,
    'data-focused': focused ? 'true' : undefined,
    'aria-disabled': item.kind === 'disabled' ? true : undefined,
    'aria-checked': item.kind === 'check' ? item.checked : undefined,
  };

  // Favicon in the mark column for bookmark-style items (Writing posts).
  const markContent = (() => {
    if (item.kind === 'check' && item.checked) return '✓';
    if (item.kind === 'link' && item.favicon) return <Identicon size={12} background />;
    return null;
  })();
  const mark = <span className={s.mark}>{markContent}</span>;

  if (item.kind === 'disabled') {
    return (
      <span {...common} ref={itemRef as (el: HTMLSpanElement | null) => void} tabIndex={-1}>
        {mark}
        <span className={s.label}>{item.label}</span>
        {'shortcut' in item && item.shortcut ? <span className={s.shortcut}>{item.shortcut}</span> : null}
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
        ref={itemRef as (el: HTMLAnchorElement | null) => void}
        tabIndex={focused ? 0 : -1}
      >
        {mark}
        <span className={s.label}>{item.label}</span>
        {item.shortcut ? <span className={s.shortcut}>{item.shortcut}</span> : null}
      </a>
    );
  }

  if (item.kind === 'submenu') {
    const open = openSub === item.id;
    return (
      <div
        {...common}
        tabIndex={-1}
        onMouseEnter={() => onDispatch({ type: 'openSub', itemId: item.id })}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'Enter') {
            e.preventDefault();
            onDispatch({ type: 'openSub', itemId: item.id, focusFirst: true });
          }
        }}
        ref={itemRef as (el: HTMLDivElement | null) => void}
        style={{ position: 'relative' }}
      >
        {mark}
        <span className={s.label}>{item.label}</span>
        <span className={s.shortcut}>▸</span>
        {open && (
          <div className={s.submenu} role="menu">
            {item.items.map((sub, i) => (
              <ItemRow
                key={sub.id}
                item={sub}
                focused={false}
                openSub={null}
                onDispatch={onDispatch}
                onClose={onClose}
                itemRef={() => {}}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // action | check
  const onSelect = () => {
    if (item.kind === 'action') item.onSelect();
    else if (item.kind === 'check' && item.onSelect) item.onSelect();
    onClose();
  };

  return (
    <button
      type="button"
      {...common}
      onClick={onSelect}
      ref={itemRef as (el: HTMLButtonElement | null) => void}
      tabIndex={focused ? 0 : -1}
    >
      {mark}
      <span className={s.label}>{item.label}</span>
      {'shortcut' in item && item.shortcut ? <span className={s.shortcut}>{item.shortcut}</span> : null}
    </button>
  );
};

export const MenuBar = ({ menus, mission }: Props) => {
  const [state, dispatch] = useReducer(menuReducer, initialMenuState);
  const barRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<number, HTMLElement>>(new Map());
  const titleRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const currentMenu = state.openMenu ? menus.find(m => m.id === state.openMenu) ?? null : null;
  const focusables = currentMenu ? focusableIndices(currentMenu.items) : [];

  const close = useCallback(() => dispatch({ type: 'close' }), []);

  // Move DOM focus to track reducer state.
  useEffect(() => {
    if (!currentMenu || state.focus < 0) return;
    const realIndex = focusables[state.focus];
    const el = itemRefs.current.get(realIndex);
    el?.focus();
  }, [state.focus, currentMenu, focusables]);

  // When the menu closes, restore focus to its title (keyboard affordance).
  useEffect(() => {
    if (state.openMenu === null) return;
    // nothing — handled on close by the title button pattern
  }, [state.openMenu]);

  const onBarKeyDown = (e: ReactKeyboardEvent) => {
    const open = state.openMenu;
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (state.openSub) {
        dispatch({ type: 'closeSub' });
      } else {
        close();
        titleRefs.current.get(open)?.focus();
      }
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const next = neighborMenu(menus, open, e.key === 'ArrowLeft' ? -1 : 1);
      dispatch({ type: 'openFromBar', menuId: next });
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      dispatch({ type: 'focusMove', direction: 'next', count: focusables.length });
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      dispatch({ type: 'focusMove', direction: 'prev', count: focusables.length });
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      dispatch({ type: 'focusMove', direction: 'first', count: focusables.length });
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      dispatch({ type: 'focusMove', direction: 'last', count: focusables.length });
      return;
    }
    if (e.key === 'Tab') {
      close();
      return;
    }
  };

  const onTitleClick = (menuId: string) => (e: ReactMouseEvent) => {
    e.stopPropagation();
    dispatch({ type: 'toggle', menuId });
  };

  const onTitleHover = (menuId: string) => () => {
    dispatch({ type: 'hoverTitle', menuId });
  };

  const onTitleKeyDown = (menuId: string) => (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      dispatch({ type: 'openFromBar', menuId });
    }
  };

  return (
    <nav aria-label="Menu bar" ref={barRef} onKeyDown={onBarKeyDown}>
      <div role="menubar" className={s.bar}>
        <span className={s.identicon}><Identicon size={15} /></span>
        {menus.map((menu) => (
          <button
            key={menu.id}
            type="button"
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={state.openMenu === menu.id}
            className={s.title}
            onClick={onTitleClick(menu.id)}
            onMouseEnter={onTitleHover(menu.id)}
            onKeyDown={onTitleKeyDown(menu.id)}
            ref={(el) => { if (el) titleRefs.current.set(menu.id, el); else titleRefs.current.delete(menu.id); }}
          >
            {menu.title}
          </button>
        ))}
        <div className={s.right}>
          <MissionStatus progress={mission} className={s.mission} />
          <Clock className={s.clock} />
          <span className={s.appMenu} aria-hidden>
            <span className={s.appIcon}>&gt;_</span>
            Terminal
          </span>
        </div>
      </div>
      {currentMenu && (
        <>
          <button
            type="button"
            aria-label="Close menu"
            className={s.scrim}
            onClick={close}
          />
          <div
            role="menu"
            className={s.menu}
            style={{ left: titleRefs.current.get(currentMenu.id)?.offsetLeft ?? 0 }}
          >
            {currentMenu.items.map((item, i) => (
              <ItemRow
                key={item.id}
                item={item}
                focused={focusables[state.focus] === i}
                openSub={state.openSub}
                onDispatch={dispatch}
                onClose={close}
                itemRef={(el) => {
                  if (el) itemRefs.current.set(i, el);
                  else itemRefs.current.delete(i);
                }}
              />
            ))}
          </div>
        </>
      )}
    </nav>
  );
};
