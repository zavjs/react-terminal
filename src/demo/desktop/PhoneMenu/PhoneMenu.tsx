import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { Menu, MenuItem } from '../data/menus';
import { Identicon } from '../Identicon/Identicon';
import { MissionStatus } from '../MissionStatus/MissionStatus';
import {
  phoneMenuReducer,
  initialPhoneMenuState,
  type PhoneMenuAction,
  type ConfirmPhase,
} from '../state/phoneMenuState';
import type { MissionProgress } from '../../heist/mission';
import s from './PhoneMenu.module.css';

type Props = { menus: Menu[]; mission: MissionProgress | null };

const BLINK_STEP_MS = 70;
const CONFIRM_HOLD_MS = 2000;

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
  confirmPhase: ConfirmPhase | null;
  onActivate: () => void;
  onInvokeAction: (item: MenuItem) => void;
  onClose: () => void;
};

// Native disclosure rows: a plain button/link/span per item kind, no menu
// roles. Screen readers announce the accordion the way it actually behaves:
// Tab moves between rows, Enter toggles a group, links follow their href.
const Row = ({ item, level, expanded, confirmPhase, onActivate, onInvokeAction, onClose }: RowProps) => {
  if (item.kind === 'separator') {
    return <hr className={s.separator} />;
  }

  const isConfirmDone = confirmPhase === 'done';
  const confirmLabel = item.kind === 'action' && item.confirm ? item.confirm.label : undefined;
  const showConfirmLabel = isConfirmDone && confirmLabel;

  const levelClass = level === 1 ? s.lvl1 : level === 2 ? s.lvl2 : undefined;
  const className = [s.row, levelClass].filter(Boolean).join(' ');
  const mark = <span className={s.mark}>{renderMark(item)}</span>;
  const annotation = annotationOf(item);
  const baseAnn = item.kind === 'submenu'
    ? <span className={s.annotation} aria-hidden>{expanded ? '▾' : '▸'}</span>
    : annotation ? <span className={s.annotation}>{annotation}</span> : null;
  const ann = showConfirmLabel ? <span className={s.annotation}>✓</span> : baseAnn;
  const label = showConfirmLabel ? confirmLabel : item.label;

  if (item.kind === 'disabled') {
    return (
      <span
        className={className}
        aria-disabled
        data-item-id={item.id}
      >
        {mark}<span className={s.label}>{label}</span>{ann}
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
        {mark}<span className={s.label}>{label}</span>{ann}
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
        {mark}<span className={s.label}>{label}</span>{ann}
      </button>
    );
  }
  // action | check
  return (
    <button
      type="button"
      className={className}
      aria-pressed={item.kind === 'check' ? item.checked : undefined}
      aria-disabled={isConfirmDone || undefined}
      data-confirm={confirmPhase ?? undefined}
      onClick={() => onInvokeAction(item)}
      data-item-id={item.id}
    >
      {mark}<span className={s.label}>{label}</span>{ann}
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
  confirm: { itemId: string; phase: ConfirmPhase } | null;
  dispatch: (a: PhoneMenuAction) => void;
  onInvokeAction: (item: MenuItem) => void;
  onClose: () => void;
};

const RowList = ({ items, level, path, confirm, dispatch, onInvokeAction, onClose }: RowListProps) => {
  const openId = path[level] ?? null;
  return (
    <ul className={s.list}>
      {items.map(item => {
        const expanded = item.kind === 'submenu' && openId === item.id;
        const confirmPhase = confirm && confirm.itemId === item.id ? confirm.phase : null;
        return (
          <li key={item.id}>
            <Row
              item={item}
              level={level}
              expanded={expanded}
              confirmPhase={confirmPhase}
              onActivate={() => dispatch({ type: 'toggleAt', level, id: item.id })}
              onInvokeAction={onInvokeAction}
              onClose={onClose}
            />
            {expanded && item.kind === 'submenu' && (
              <RowList
                items={item.items}
                level={level + 1}
                path={path}
                confirm={confirm}
                dispatch={dispatch}
                onInvokeAction={onInvokeAction}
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
  const [statusText, setStatusText] = useState('');
  // Confirm animation timers plus a session token. `clearTimeout` can't
  // cancel an in-flight `await item.onSelect()`; every scheduled callback
  // compares the token it captured against the current one and bails if
  // the session changed.
  const confirmTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const confirmSession = useRef(0);
  const clearConfirmTimers = useCallback(() => {
    confirmTimers.current.forEach(clearTimeout);
    confirmTimers.current = [];
  }, []);
  const invalidateConfirm = useCallback(() => {
    confirmSession.current += 1;
    clearConfirmTimers();
    setStatusText('');
  }, [clearConfirmTimers]);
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
        focusAfterCollapseRef.current = state.path[state.path.length - 1];
        dispatch({ type: 'collapseFrom', level: state.path.length - 1 });
      } else {
        invalidateConfirm();
        dispatch({ type: 'close' });
        brandRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.open, state.path, invalidateConfirm]);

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

  useEffect(() => () => invalidateConfirm(), [invalidateConfirm]);

  const close = useCallback(() => {
    invalidateConfirm();
    dispatch({ type: 'close' });
  }, [invalidateConfirm]);

  const onInvokeAction = useCallback((item: MenuItem) => {
    if (item.kind !== 'action' && item.kind !== 'check') return;

    if (state.confirm !== null) return;

    if (item.kind === 'action' && item.confirm) {
      const { confirm } = item;
      clearConfirmTimers();
      const mySession = confirmSession.current;
      const stillCurrent = () => confirmSession.current === mySession;
      const phases: ConfirmPhase[] = ['blinkOff', 'blinkOn', 'blinkOff', 'blinkOn'];
      phases.forEach((phase, i) => {
        confirmTimers.current.push(setTimeout(() => {
          if (!stillCurrent()) return;
          dispatch({ type: 'confirmPhase', itemId: item.id, phase });
        }, i * BLINK_STEP_MS));
      });
      confirmTimers.current.push(setTimeout(async () => {
        if (!stillCurrent()) return;
        try {
          await Promise.resolve(item.onSelect());
          if (!stillCurrent()) return;
          dispatch({ type: 'confirmPhase', itemId: item.id, phase: 'done' });
          setStatusText(confirm.successStatus);
          confirmTimers.current.push(setTimeout(() => {
            if (!stillCurrent()) return;
            dispatch({ type: 'confirmClear' });
            setStatusText('');
          }, CONFIRM_HOLD_MS));
        } catch {
          if (!stillCurrent()) return;
          dispatch({ type: 'confirmClear' });
          setStatusText(confirm.failureStatus);
        }
      }, phases.length * BLINK_STEP_MS));
      return;
    }

    if (item.kind === 'action') item.onSelect();
    else if (item.kind === 'check' && item.onSelect) item.onSelect();
    close();
  }, [state.confirm, clearConfirmTimers, close]);

  // Brand toggles the disclosure. When it's a close action, go through the
  // `close` helper so pending confirmation timers get cancelled and the
  // session token advances.
  const onBrandClick = () => {
    if (state.open) close();
    else dispatch({ type: 'open' });
  };

  const onBrandKeyDown = (e: ReactKeyboardEvent) => {
    // ArrowDown opens the panel (keyboard affordance mirroring the desktop
    // menu). Enter and Space must fall through to the native button click so
    // the disclosure can also close with the keyboard.
    if (e.key === 'ArrowDown') {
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
      <span role="status" aria-live="polite" className={s.srOnly}>{statusText}</span>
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
              confirm={state.confirm}
              dispatch={dispatch}
              onInvokeAction={onInvokeAction}
              onClose={close}
            />
          </div>
        </>
      )}
    </nav>
  );
};
