import { useReducer, useEffect, useMemo, useRef, useCallback } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react';
import { menuReducer, initialMenuState, type MenuAction } from './menuState';
import type { Menu, MenuItem } from './menus';
import { Identicon } from './Identicon';
import { Clock } from './Clock';
import { MissionStatus } from './MissionStatus';
import { PhoneMenu } from './PhoneMenu';
import { useMediaQuery } from './useMediaQuery';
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
  /** Current sub-trigger id when this row's parent is the open menu. Only
   *  used by submenu rows to decide whether their panel is open. */
  openSub: string | null;
  /** This row's focusable position within its parent menu, needed so the
   *  submenu opener can tell the reducer where to restore focus on close. */
  triggerFocus: number;
  subItems: MenuItem[] | null;
  subFocusables: number[];
  subFocus: number;
  subItemRef: (realIndex: number, el: HTMLElement | null) => void;
  onDispatch: (action: MenuAction) => void;
  /** Schedule a submenu close after a grace period. Sibling rows call this
   *  on mouseenter so a diagonal pointer path to the submenu doesn't trip
   *  an immediate close. The submenu's container cancels the timer when the
   *  pointer arrives. */
  onScheduleCloseSub: () => void;
  onCancelCloseSub: () => void;
  onClose: () => void;
  itemRef: (el: HTMLElement | null) => void;
};

const ItemRow = ({
  item,
  focused,
  openSub,
  triggerFocus,
  subItems,
  subFocusables,
  subFocus,
  subItemRef,
  onDispatch,
  onScheduleCloseSub,
  onCancelCloseSub,
  onClose,
  itemRef,
}: ItemRowProps) => {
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

  // Hovering any non-submenu row schedules a sibling-submenu close after a
  // grace period. The submenu container cancels it on its own mouseenter so
  // a diagonal pointer path to the panel doesn't lose the submenu.
  const onMouseEnterCloseSub = item.kind === 'submenu'
    ? undefined
    : onScheduleCloseSub;

  if (item.kind === 'disabled') {
    return (
      <span
        {...common}
        ref={itemRef as (el: HTMLSpanElement | null) => void}
        onMouseEnter={onMouseEnterCloseSub}
        tabIndex={-1}
      >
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
        onMouseEnter={onMouseEnterCloseSub}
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
        onMouseEnter={() => {
          onCancelCloseSub();
          onDispatch({ type: 'openSub', itemId: item.id, triggerFocus });
        }}
        ref={itemRef as (el: HTMLDivElement | null) => void}
        style={{ position: 'relative' }}
      >
        {mark}
        <span className={s.label}>{item.label}</span>
        <span className={s.shortcut}>▸</span>
        {open && subItems && (
          <div className={s.submenu} role="menu" onMouseEnter={onCancelCloseSub}>
            {subItems.map((sub, si) => (
              <ItemRow
                key={sub.id}
                item={sub}
                focused={subFocusables[subFocus] === si}
                openSub={null}
                triggerFocus={0}
                subItems={null}
                subFocusables={[]}
                subFocus={-1}
                subItemRef={() => {}}
                onDispatch={onDispatch}
                onScheduleCloseSub={onCancelCloseSub}
                onCancelCloseSub={onCancelCloseSub}
                onClose={onClose}
                itemRef={(el) => subItemRef(si, el)}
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
      onMouseEnter={onMouseEnterCloseSub}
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
  const isPhone = useMediaQuery('(max-width: 699px)');
  if (isPhone) return <PhoneMenu menus={menus} mission={mission} />;
  return <DesktopMenu menus={menus} mission={mission} />;
};

const DesktopMenu = ({ menus, mission }: Props) => {
  const [state, dispatch] = useReducer(menuReducer, initialMenuState);
  const itemRefs = useRef<Map<number, HTMLElement>>(new Map());
  const subItemRefs = useRef<Map<number, HTMLElement>>(new Map());
  const titleRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const currentMenu = state.openMenu ? menus.find(m => m.id === state.openMenu) ?? null : null;
  const focusables = useMemo(
    () => (currentMenu ? focusableIndices(currentMenu.items) : []),
    [currentMenu],
  );

  const subTrigger = currentMenu && state.openSub
    ? currentMenu.items.find(i => i.kind === 'submenu' && i.id === state.openSub)
    : null;
  const subItems = subTrigger && subTrigger.kind === 'submenu' ? subTrigger.items : null;
  const subFocusables = useMemo(
    () => (subItems ? focusableIndices(subItems) : []),
    [subItems],
  );

  const close = useCallback(() => dispatch({ type: 'close' }), []);

  // Grace period for submenu close: a sibling-row mouseenter arms a timer the
  // submenu panel cancels when the pointer arrives. Without this the pointer's
  // diagonal path from the trigger label to the panel would clip a sibling
  // and lose the submenu.
  const closeSubTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelCloseSub = useCallback(() => {
    if (closeSubTimer.current !== null) {
      clearTimeout(closeSubTimer.current);
      closeSubTimer.current = null;
    }
  }, []);
  const scheduleCloseSub = useCallback(() => {
    cancelCloseSub();
    closeSubTimer.current = setTimeout(() => {
      closeSubTimer.current = null;
      dispatch({ type: 'closeSub' });
    }, 180);
  }, [cancelCloseSub]);
  useEffect(() => () => cancelCloseSub(), [cancelCloseSub]);

  // Move DOM focus to track reducer state: submenu takes priority when open.
  useEffect(() => {
    if (!currentMenu) return;
    if (state.openSub !== null && state.subFocus >= 0) {
      const realIndex = subFocusables[state.subFocus];
      subItemRefs.current.get(realIndex)?.focus();
      return;
    }
    if (state.focus >= 0) {
      const realIndex = focusables[state.focus];
      itemRefs.current.get(realIndex)?.focus();
    }
  }, [state.focus, state.subFocus, state.openSub, currentMenu, focusables, subFocusables]);

  const onBarKeyDown = (e: ReactKeyboardEvent) => {
    const open = state.openMenu;
    if (!open) return;
    const inSub = state.openSub !== null;
    const count = inSub ? subFocusables.length : focusables.length;

    if (e.key === 'Escape') {
      e.preventDefault();
      if (inSub) {
        dispatch({ type: 'closeSub' });
      } else {
        close();
        titleRefs.current.get(open)?.focus();
      }
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (inSub) dispatch({ type: 'closeSub' });
      else dispatch({ type: 'openFromBar', menuId: neighborMenu(menus, open, -1) });
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (inSub) return; // ArrowRight inside a submenu does nothing (no deeper nesting)
      dispatch({ type: 'openFromBar', menuId: neighborMenu(menus, open, 1) });
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      dispatch({ type: 'focusMove', direction: 'next', count });
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      dispatch({ type: 'focusMove', direction: 'prev', count });
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      dispatch({ type: 'focusMove', direction: 'first', count });
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      dispatch({ type: 'focusMove', direction: 'last', count });
      return;
    }
    if (e.key === 'Tab') {
      close();
      return;
    }
    // Keyboard entry into a submenu from its trigger row.
    if ((e.key === 'Enter' || e.key === ' ') && !inSub && state.focus >= 0 && currentMenu) {
      const realIndex = focusables[state.focus];
      const item = currentMenu.items[realIndex];
      if (item && item.kind === 'submenu') {
        e.preventDefault();
        dispatch({ type: 'openSub', itemId: item.id, triggerFocus: state.focus, focusFirst: true });
      }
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
      // Stop bubble to onBarKeyDown: openFromBar already lands on focus 0,
      // a parallel focusMove would push it past the first item.
      e.stopPropagation();
      dispatch({ type: 'openFromBar', menuId });
    }
  };

  return (
    <nav aria-label="Menu bar" onKeyDown={onBarKeyDown}>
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
            {currentMenu.items.map((item, i) => {
              const triggerFocus = focusables.indexOf(i);
              return (
                <ItemRow
                  key={item.id}
                  item={item}
                  focused={focusables[state.focus] === i}
                  openSub={state.openSub}
                  triggerFocus={triggerFocus}
                  subItems={subItems}
                  subFocusables={subFocusables}
                  subFocus={state.subFocus}
                  subItemRef={(ri, el) => {
                    if (el) subItemRefs.current.set(ri, el);
                    else subItemRefs.current.delete(ri);
                  }}
                  onDispatch={dispatch}
                  onScheduleCloseSub={scheduleCloseSub}
                  onCancelCloseSub={cancelCloseSub}
                  onClose={close}
                  itemRef={(el) => {
                    if (el) itemRefs.current.set(i, el);
                    else itemRefs.current.delete(i);
                  }}
                />
              );
            })}
          </div>
        </>
      )}
    </nav>
  );
};
