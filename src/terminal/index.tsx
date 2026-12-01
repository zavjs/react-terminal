import { useRef, useEffect, useCallback, useState, useMemo } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { TerminalProps, Tree } from './types';
import { resolveTabStyle } from './tabStyle';
import { useBackgroundServices } from './hooks/useBackgroundServices';
import { useTabs } from './hooks/useTabs';
import { SettingsModal } from './components/SettingsModal';
import { MenuBar } from './components/MenuBar/MenuBar';
import { TabBar } from './components/TabBar/TabBar';
import { createBus } from './utils/bus';
import { buildCssVars } from './cssVars';
import { TerminalPane } from './TerminalPane';
import { useSplitter } from './split/useSplitter';
import { useTabDnd } from './split/useTabDnd';
import { TabPaneGrid } from './split/TabPaneGrid';
import { useNarrowWrapper } from './split/useNarrowWrapper';
import styles from './Terminal.module.css';

const Terminal = (props: TerminalProps) => {
  const {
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
  const wrapperRef = useRef<HTMLDivElement>(null);
  const tabContentRef = useRef<HTMLDivElement>(null);

  const {
    tabList,
    activeId,
    split,
    narrow,
    activateTab, addTab, closeTab,
    dispatch,
  } = useTabs({ tabs, initialLayout: props.initialLayout, registry });

  useNarrowWrapper(wrapperRef, dispatch);

  // Deferred teardown: StrictMode's simulated unmount would otherwise
  // abort every live program. The timer gets cancelled if the remount's
  // setup fires first.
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

  const splitterHandlers = useSplitter({ split, dispatch, contentRef: tabContentRef });
  const dnd = useTabDnd({
    activeId,
    split,
    dispatch,
    contentRef: tabContentRef,
    enabled: !narrow,
  });

  const tabStyle = resolveTabStyle(profile?.tabs);
  const cssVars = buildCssVars(profile, tabStyle);

  const hasSettings = !!(profiles && profile && onProfileChange);
  const hasTabs = tabs === true || (Array.isArray(tabs) && tabs.length > 0);
  const toggleSettings = () => setSettingsOpen(o => !o);

  return (
    <div ref={wrapperRef} className={styles.wrapper} style={cssVars} onKeyDown={handleWrapperKeyDown}>
      {hasTabs ? (
        <TabBar
          tabList={tabList}
          activeId={activeId}
          tabProps={dnd.tabProps}
          activateTab={activateTab}
          closeTab={closeTab}
          addTab={addTab}
          hasSettings={hasSettings}
          onOpenSettings={toggleSettings}
        />
      ) : (
        <MenuBar hasSettings={hasSettings} onOpenSettings={toggleSettings} />
      )}

      {hasTabs ? (
        <TabPaneGrid
          tabList={tabList}
          activeId={activeId}
          split={split}
          activateTab={activateTab}
          contentRef={tabContentRef}
          splitterHandlers={splitterHandlers}
          dndContentProps={dnd.contentProps}
          dndOverlayState={dnd.overlayState}
          renderPane={(tab, isFocused) => (
            <TerminalPane
              {...props}
              tree={sharedTree}
              onTreeChange={setSharedTree}
              bus={activeBus}
              autoStart={tab.program}
              tabId={tab.id}
              registry={registry}
              onTitleChange={(title) => dispatch({ type: 'rename', id: tab.id, label: title })}
              onOutput={() => dispatch({ type: 'markUnread', id: tab.id })}
              onExit={() => closeTab(tab.id)}
              autoFocus={isFocused}
            />
          )}
        />
      ) : (
        <TerminalPane {...props} bus={activeBus} />
      )}

      {hasSettings && profiles && profile && onProfileChange && settingsOpen && (
        <SettingsModal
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
export { resolvePath, getNodeAtPath } from './utils/path';
export { hyperlink } from './utils/hyperlink';
export { isDir } from './types';
export type { TerminalProps, TabConfig, InitialLayout, Command, CommandResult, Tree, TreeNode, FileNode, DirNode, TerminalProfile, CursorStyle, Program, ProgramCtx, Bus, ShellCommandEvent } from './types';
