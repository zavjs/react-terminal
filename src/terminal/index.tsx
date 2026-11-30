import { useRef, useEffect, useCallback, useState, useMemo } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { TerminalProps, Tree } from './types';
import { resolveTabStyle } from './tabStyle';
import { useBackgroundServices } from './hooks/useBackgroundServices';
import { useTabs } from './hooks/useTabs';
import { SettingsModal } from './components/SettingsModal';
import { SettingsDrawer } from './components/SettingsDrawer';
import { createBus } from './utils/bus';
import { buildCssVars } from './cssVars';
import { GearIcon } from './icons/GearIcon';
import { TerminalPane } from './TerminalPane';
import { SPLIT_RATIO_MIN, SPLIT_RATIO_MAX } from './split/constants';
import { gridStyleFor, paneAreaFor, splitterAreaFor } from './split/layout';
import { useSplitter } from './split/useSplitter';
import styles from './Terminal.module.css';

const Terminal = (props: TerminalProps) => {
  const {
    settingsDisplay = 'modal',
    profiles,
    profile,
    onProfileChange,
    tabs = false,
    initialTree = {},
    services,
  } = props;

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sharedTree, setSharedTree] = useState<Tree>(initialTree);
  const sharedTreeRef = useRef(sharedTree);
  sharedTreeRef.current = sharedTree;

  const registry = useRef(new Map<string, AbortController>());
  const teardownTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const tabContentRef = useRef<HTMLDivElement>(null);

  const {
    tabList, setTabList,
    activeId,
    split, setSplit,
    visibleIdsRef, slotOf,
    activateTab, addTab, closeTab,
  } = useTabs({ tabs, initialLayout: props.initialLayout, registry });

  // Defer teardown by a microtask-ish tick so StrictMode's simulated unmount
  // does not abort live programs. A real unmount's cleanup fires and the
  // timer runs; a StrictMode remount's setup fires first and cancels it.
  useEffect(() => {
    if (teardownTimer.current !== undefined) {
      clearTimeout(teardownTimer.current);
      teardownTimer.current = undefined;
    }
    const reg = registry.current;
    return () => {
      teardownTimer.current = setTimeout(() => {
        reg.forEach(ac => ac.abort());
        reg.clear();
        teardownTimer.current = undefined;
      }, 0);
    };
  }, []);

  const sharedBus = useMemo(() => createBus(), []);
  const activeBus = props.bus ?? sharedBus;

  useBackgroundServices(services, activeBus, sharedTreeRef, registry);

  const handleWrapperKeyDown = useCallback((event: ReactKeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key === ',') {
      event.preventDefault();
      setSettingsOpen(o => !o);
    }
  }, []);

  const splitterHandlers = useSplitter({ split, setSplit, contentRef: tabContentRef });

  const tabStyle = resolveTabStyle(profile?.tabs);
  const cssVars = buildCssVars(profile, tabStyle);

  const hasSettings = profiles && profile && onProfileChange;
  const hasTabs = tabs === true || (Array.isArray(tabs) && tabs.length > 0);

  return (
    <div className={styles.wrapper} style={cssVars} onKeyDown={handleWrapperKeyDown}>
      {hasTabs ? (
        <div className={styles.tabBar}>
          <div className={styles.dots}>
            <span className={`${styles.barOption} ${styles.red}`} />
            <span className={`${styles.barOption} ${styles.blue}`} />
            <span className={`${styles.barOption} ${styles.green}`} />
          </div>
          <div className={styles.tabStrip}>
            {tabList.map(tab => (
              <div
                key={tab.id}
                className={`${styles.tab} ${tab.id === activeId ? styles.activeTab : ''}`}
                onClick={() => activateTab(tab.id)}
              >
                <span className={styles.tabLabel}>
                  {tab.unread && <span className={styles.unreadDot}>•</span>}
                  {tab.label}
                </span>
                {tabList.length > 1 && (
                  <button
                    className={styles.closeBtn}
                    onClick={e => { e.stopPropagation(); closeTab(tab.id); }}
                  >×</button>
                )}
              </div>
            ))}
          </div>
          <button className={styles.addBtn} onClick={addTab} title="New tab">+</button>
          {hasSettings && (
            <button
              className={styles.settingsBtn}
              onClick={() => setSettingsOpen(o => !o)}
              title="Settings (⌘,)"
            >
              <GearIcon />
            </button>
          )}
        </div>
      ) : (
        <div className={styles.menuBar}>
          <span className={`${styles.barOption} ${styles.red}`} />
          <span className={`${styles.barOption} ${styles.blue}`} />
          <span className={`${styles.barOption} ${styles.green}`} />
          <div className={styles.menuBarSpacer} />
          {hasSettings && (
            <button
              className={styles.settingsBtn}
              onClick={e => { e.stopPropagation(); setSettingsOpen(o => !o); }}
              title="Settings (⌘,)"
            >
              <GearIcon />
            </button>
          )}
        </div>
      )}

      {hasTabs ? (
        <div
          ref={tabContentRef}
          className={styles.tabContent}
          style={gridStyleFor(split)}
        >
          {/* Panes render as a single flat list of keyed siblings in every
              layout. Re-parenting a `TerminalPane` on layout change would
              unmount `useTerminal` and discard its log and open input queue
              — see split spec §5.1. */}
          {tabList.map(tab => {
            const slot = slotOf(tab.id);
            const isVisible = slot !== null;
            const isFocused = isVisible && tab.id === activeId;
            return (
              <div
                key={tab.id}
                className={`${styles.paneWrap} ${split && isFocused ? styles.paneFocused : ''}`}
                style={isVisible ? paneAreaFor(slot!, split) : { display: 'none' }}
                onFocusCapture={() => activateTab(tab.id)}
                onPointerDown={() => activateTab(tab.id)}
              >
                <TerminalPane
                  {...props}
                  tree={sharedTree}
                  onTreeChange={setSharedTree}
                  bus={activeBus}
                  autoStart={tab.program}
                  tabId={tab.id}
                  registry={registry}
                  onTitleChange={(title) => setTabList(prev => prev.map(t => t.id === tab.id ? { ...t, label: title } : t))}
                  onOutput={() => {
                    if (!visibleIdsRef.current.includes(tab.id)) {
                      setTabList(prev => prev.map(t => t.id === tab.id ? { ...t, unread: true } : t));
                    }
                  }}
                  onExit={() => closeTab(tab.id)}
                  autoFocus={tab.id === activeId}
                />
              </div>
            );
          })}
          {split && (
            <div
              className={styles.splitter}
              role="separator"
              aria-orientation={split.direction === 'row' ? 'vertical' : 'horizontal'}
              aria-valuemin={Math.round(SPLIT_RATIO_MIN * 100)}
              aria-valuemax={Math.round(SPLIT_RATIO_MAX * 100)}
              aria-valuenow={Math.round(split.ratio * 100)}
              tabIndex={0}
              style={{
                ...splitterAreaFor(split),
                cursor: split.direction === 'row' ? 'col-resize' : 'row-resize',
              }}
              onPointerDown={splitterHandlers.onPointerDown}
              onKeyDown={splitterHandlers.onKeyDown}
            />
          )}
        </div>
      ) : (
        <TerminalPane {...props} bus={activeBus} />
      )}

      {hasSettings && settingsDisplay === 'modal' && settingsOpen && (
        <SettingsModal
          profiles={profiles}
          profile={profile}
          onChange={onProfileChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {hasSettings && settingsDisplay === 'drawer' && (
        <SettingsDrawer
          open={settingsOpen}
          profiles={profiles}
          profile={profile}
          onChange={onProfileChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
};

export default Terminal;
export { createBus } from './utils/bus';
export type { TerminalProps, TabConfig, InitialLayout, Command, CommandResult, Tree, TerminalProfile, CursorStyle, Program, ProgramCtx, Bus, ShellCommandEvent } from './types';
