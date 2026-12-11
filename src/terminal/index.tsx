import { useRef, useEffect, useCallback, useState, useMemo, forwardRef } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { TerminalProps, TerminalHandle, Tree } from './types';
import { resolveTabStyle } from './tabStyle';
import { useBackgroundServices } from './hooks/useBackgroundServices';
import { useTabs } from './hooks/useTabs';
import { useLayoutApi } from './hooks/useLayoutApi';
import type { PaneControllerRegistry } from './hooks/paneControllers';
import { SettingsModal } from './components/SettingsModal';
import { WindowChrome } from './components/WindowChrome/WindowChrome';
import { createBus } from './utils/bus';
import { buildCssVars } from './cssVars';
import { TerminalPane } from './TerminalPane';
import { useSplitter } from './split/useSplitter';
import { useTabDnd } from './split/useTabDnd';
import { TabPaneGrid } from './split/TabPaneGrid';
import { useNarrowWrapper } from './split/useNarrowWrapper';
import styles from './Terminal.module.css';

const Terminal = forwardRef<TerminalHandle, TerminalProps>((props, ref) => {
  const {
    profiles,
    profile,
    onProfileChange,
    tabs = false,
    initialTree = {},
    services,
    chrome = 'mac-modern',
    className,
  } = props;

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sharedTree, setSharedTree] = useState<Tree>(initialTree);
  const sharedTreeRef = useRef(sharedTree);
  sharedTreeRef.current = sharedTree;

  const registry = useRef(new Map<string, AbortController>());
  const paneControllers = useRef<PaneControllerRegistry>(new Map());
  const teardownTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const tabContentRef = useRef<HTMLDivElement>(null);

  const {
    state: layoutState,
    tabList,
    activeId,
    split,
    narrow,
    activateTab, addTab, closeTab,
    dispatch,
  } = useTabs({ tabs, initialLayout: props.initialLayout, registry });

  useNarrowWrapper(wrapperRef, dispatch);

  const hasTabs = tabs === true || (Array.isArray(tabs) && tabs.length > 0);
  const { splitterCallbacks } = useLayoutApi({
    state: layoutState,
    dispatch,
    hasTabs,
    registry,
    paneControllers,
    onLayoutChange: props.onLayoutChange,
    ref,
  });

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

  const splitterHandlers = useSplitter({
    split,
    dispatch,
    contentRef: tabContentRef,
    ...splitterCallbacks,
  });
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
  const toggleSettings = () => setSettingsOpen(o => !o);

  const body = hasTabs ? (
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
          paneControllers={paneControllers}
          sharedTreeRef={sharedTreeRef}
          onTitleChange={(title) => dispatch({ type: 'rename', id: tab.id, label: title })}
          onOutput={() => dispatch({ type: 'markUnread', id: tab.id })}
          onExit={() => closeTab(tab.id)}
          autoFocus={isFocused}
        />
      )}
    />
  ) : (
    <TerminalPane
      {...props}
      bus={activeBus}
      tabId={layoutState.tabList[0]?.id}
      paneControllers={paneControllers}
      sharedTreeRef={sharedTreeRef}
    />
  );

  return (
    <WindowChrome
      ref={wrapperRef}
      preset={chrome}
      narrow={narrow}
      className={[styles.wrapper, className].filter(Boolean).join(' ')}
      style={cssVars}
      onKeyDown={handleWrapperKeyDown}
      tabs={{
        enabled: hasTabs,
        list: tabList,
        activeId,
        activate: activateTab,
        close: closeTab,
        add: addTab,
        dndProps: dnd.tabProps,
      }}
      settings={{ enabled: hasSettings, toggle: toggleSettings }}
    >
      {body}
      {hasSettings && profiles && profile && onProfileChange && settingsOpen && (
        <SettingsModal
          profiles={profiles}
          profile={profile}
          onChange={onProfileChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </WindowChrome>
  );
});

Terminal.displayName = 'Terminal';

export default Terminal;
export { createBus } from './utils/bus';
export { resolvePath, getNodeAtPath } from './utils/path';
export { hyperlink } from './utils/hyperlink';
export { isDir } from './types';
export type { TerminalProps, TerminalHandle, RunOptions, TabConfig, InitialLayout, Command, CommandResult, Tree, TreeNode, FileNode, DirNode, TerminalProfile, CursorStyle, Program, ProgramCtx, Bus, ShellCommandEvent, ChromePreset, ChromePart } from './types';
export type { TerminalLayout, TerminalLayoutTab, TerminalLayoutSplit } from './types';
