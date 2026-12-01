import {
  forwardRef,
  useCallback,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import type { ChromePreset } from '../../types';
import type { Tab } from '../../split/types';
import type { DndTabProps } from '../../split/useTabDnd';
import { GearIcon } from '../../icons/GearIcon';
import macModernStyles from './presets/mac-modern.module.css';
import macClassicStyles from './presets/mac-classic.module.css';
import noneStyles from './presets/none.module.css';

type PresetStyles = Readonly<Record<string, string>>;

const PRESET_STYLES: Record<ChromePreset, PresetStyles> = {
  'mac-modern': macModernStyles,
  'mac-classic': macClassicStyles,
  none: noneStyles,
};

const CONTROL_ORDER: ReadonlyArray<'close' | 'minimize' | 'zoom'> = ['close', 'minimize', 'zoom'];

type TabsConfig = {
  enabled: boolean;
  list: Tab[];
  activeId: string;
  activate: (id: string) => void;
  close: (id: string) => void;
  add: () => void;
  dndProps: (id: string) => DndTabProps;
};

type SettingsConfig = {
  enabled: boolean;
  toggle: () => void;
};

type Props = {
  preset: ChromePreset;
  tabs: TabsConfig;
  settings: SettingsConfig;
  narrow: boolean;
  className?: string;
  style?: CSSProperties;
  onKeyDown?: (event: ReactKeyboardEvent) => void;
  children: ReactNode;
};

const cn = (...parts: Array<string | undefined | false>) =>
  parts.filter(Boolean).join(' ');

export const WindowChrome = forwardRef<HTMLDivElement, Props>(function WindowChrome(
  { preset, tabs, settings, narrow, className, style, onKeyDown, children },
  ref,
) {
  const s = PRESET_STYLES[preset];
  const hasTabs = tabs.enabled;
  const titleBarVisible = preset !== 'none' || hasTabs;

  const [focusedTabId, setFocusedTabId] = useState<string | null>(null);
  const effectiveFocusTabId = focusedTabId && tabs.list.some(t => t.id === focusedTabId)
    ? focusedTabId
    : tabs.activeId;

  const canClose = tabs.list.length > 1;

  const handleTabListKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!tabs.list.length) return;
    const list = event.currentTarget;
    const currentIndex = Math.max(0, tabs.list.findIndex(t => t.id === effectiveFocusTabId));
    const focusTabAt = (idx: number) => {
      const next = tabs.list[idx];
      if (!next) return;
      setFocusedTabId(next.id);
      queueMicrotask(() => {
        const el = list.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(next.id)}"]`);
        el?.focus();
      });
    };
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault();
        focusTabAt((currentIndex - 1 + tabs.list.length) % tabs.list.length);
        break;
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault();
        focusTabAt((currentIndex + 1) % tabs.list.length);
        break;
      case 'Home':
        event.preventDefault();
        focusTabAt(0);
        break;
      case 'End':
        event.preventDefault();
        focusTabAt(tabs.list.length - 1);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        tabs.activate(effectiveFocusTabId);
        break;
      case 'Delete':
      case 'Backspace':
        if (canClose) {
          event.preventDefault();
          tabs.close(effectiveFocusTabId);
        }
        break;
    }
  }, [tabs, effectiveFocusTabId, canClose]);

  return (
    <div
      ref={ref}
      className={cn(s.window, hasTabs && s.windowWithTabs, narrow && s.windowNarrow, className)}
      style={style}
      onKeyDown={onKeyDown}
      data-part="window"
      data-chrome={preset}
    >
      {titleBarVisible && (
        <div
          className={cn(s.titleBar, hasTabs && s.titleBarWithTabs)}
          data-part="titleBar"
        >
          <div className={s.controls}>
            {CONTROL_ORDER.map(control => (
              <span
                key={control}
                className={cn(s.control, s[`control_${control}`])}
                data-part="control"
                data-control={control}
                aria-hidden="true"
              />
            ))}
          </div>
          <div className={s.title} data-part="title">Terminal</div>
          {hasTabs && (
            <div
              className={s.tabList}
              data-part="tabList"
              role="tablist"
              aria-label="Terminal sessions"
              onKeyDown={handleTabListKeyDown}
            >
              {tabs.list.map(tab => {
                const isActive = tab.id === tabs.activeId;
                const isTabFocused = tab.id === effectiveFocusTabId;
                return (
                  <div
                    key={tab.id}
                    role="tab"
                    aria-selected={isActive}
                    tabIndex={isTabFocused ? 0 : -1}
                    data-tab-id={tab.id}
                    className={s.tab}
                    data-part="tab"
                    {...(isActive ? { 'data-active': '' } : {})}
                    {...(tab.unread ? { 'data-unread': '' } : {})}
                    {...tabs.dndProps(tab.id)}
                    onClick={() => {
                      setFocusedTabId(tab.id);
                      tabs.activate(tab.id);
                    }}
                    onFocus={() => setFocusedTabId(tab.id)}
                  >
                    {tab.unread && (
                      <span className={s.tabUnread} aria-hidden="true">•</span>
                    )}
                    <span className={s.tabLabel}>{tab.label}</span>
                    {canClose && (
                      <button
                        type="button"
                        className={s.tabClose}
                        aria-label={`Close ${tab.label}`}
                        tabIndex={-1}
                        onClick={e => { e.stopPropagation(); tabs.close(tab.id); }}
                      >×</button>
                    )}
                  </div>
                );
              })}
              <button
                type="button"
                className={s.tabAdd}
                data-part="tabAdd"
                aria-label="New tab"
                title="New tab"
                onClick={tabs.add}
              >+</button>
            </div>
          )}
          {settings.enabled && (
            <div className={s.actions}>
              <button
                type="button"
                className={s.settingsButton}
                data-part="settingsButton"
                aria-label="Settings"
                title="Settings (⌘,)"
                onClick={e => { e.stopPropagation(); settings.toggle(); }}
              >
                <GearIcon />
              </button>
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  );
});
