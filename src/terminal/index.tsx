import { useRef, useEffect, useCallback, useState, useMemo } from 'react';
import { nanoid } from 'nanoid';
import type { TerminalProps, Tree, Program } from './types';
import { resolveTabStyle } from './tabStyle';
import { useTerminal } from './hooks/useTerminal';
import { useBackgroundServices } from './hooks/useBackgroundServices';
import { SettingsModal } from './components/SettingsModal';
import { SettingsDrawer } from './components/SettingsDrawer';
import { ansiToSpans } from './utils/ansi';
import { createBus } from './utils/bus';
import { renderLine } from './utils/output';
import styles from './Terminal.module.css';

const GearIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 15.5A3.5 3.5 0 018.5 12 3.5 3.5 0 0112 8.5a3.5 3.5 0 013.5 3.5 3.5 3.5 0 01-3.5 3.5m7.43-2.92c.04-.32.07-.64.07-.97 0-.33-.03-.66-.07-1l2.11-1.63c.19-.15.24-.42.12-.64l-2-3.46c-.12-.22-.39-.3-.61-.22l-2.49 1c-.52-.4-1.08-.73-1.69-.98l-.38-2.65C14.46 2.18 14.25 2 14 2h-4c-.25 0-.46.18-.49.42l-.38 2.65c-.61.25-1.17.59-1.69.98l-2.49-1c-.23-.09-.49 0-.61.22l-2 3.46c-.13.22-.07.49.12.64L4.57 11c-.04.34-.07.67-.07 1 0 .33.03.65.07.97l-2.11 1.66c-.19.15-.25.42-.12.64l2 3.46c.12.22.39.3.61.22l2.49-1.01c.52.4 1.08.73 1.69.98l.38 2.65c.03.24.24.42.49.42h4c.25 0 .46-.18.49-.42l.38-2.65c.61-.25 1.17-.58 1.69-.98l2.49 1.01c.22.08.49 0 .61-.22l2-3.46c.12-.22.07-.49-.12-.64l-2.11-1.66z" />
  </svg>
);

type Tab = { id: string; label: string; program?: Program; unread?: boolean };

type TerminalPaneProps = TerminalProps & {
  autoStart?: Program;
  tabId?: string;
  registry?: React.MutableRefObject<Map<string, AbortController>>;
  onTitleChange?: (title: string) => void;
  onOutput?: () => void;
  onExit?: () => void;
};

const TerminalPane = (props: TerminalPaneProps) => {
  const { autoStart, tabId, registry, onTitleChange, onOutput, onExit, ...terminalProps } = props;
  const {
    log, openLine, lastLogin, prompt, programPrompt, inputLocked,
    submitInput, submitProgramInput, abortProgram,
    launchProgram, navigateHistory, navigateProgramHistory, programCompleterRef,
    clearLog, complete,
    isProgramRunning,
  } = useTerminal({ ...terminalProps, onTitleChange, onOutput, onExit });

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLDivElement>(null);
  const completionsRef = useRef<string[]>([]);
  const completionIdxRef = useRef(0);

  useEffect(() => { inputRef.current?.focus(); }, []);

  // Start the tab's program exactly once. The registry check prevents a
  // second fire under StrictMode — the first run registers the AC, so the
  // second run finds it and skips. Cleanup does not abort (only closeTab does).
  useEffect(() => {
    if (!autoStart || !tabId || !registry) return;
    if (registry.current.has(tabId)) return;
    const ac = new AbortController();
    registry.current.set(tabId, ac);
    launchProgram(autoStart, [], ac, { isFirstProgram: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [log, openLine]);

  const setInputValue = useCallback((text: string) => {
    const el = inputRef.current;
    if (!el) return;
    el.textContent = text;
    const range = document.createRange();
    const sel = window.getSelection();
    range.selectNodeContents(el);
    range.collapse(false);
    sel?.removeAllRanges();
    sel?.addRange(range);
  }, []);

  const resetCompletion = () => {
    completionsRef.current = [];
    completionIdxRef.current = 0;
  };

  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    if (inputLocked) return;
    if (event.key === 'Tab') {
      event.preventDefault();
      if (isProgramRunning) {
        const completer = programCompleterRef.current;
        if (!completer) return;
        const input = inputRef.current?.textContent ?? '';
        if (!completionsRef.current.length) {
          completionsRef.current = completer(input);
          completionIdxRef.current = 0;
        }
        const matches = completionsRef.current;
        if (!matches.length) return;
        setInputValue(matches[completionIdxRef.current]);
        completionIdxRef.current = (completionIdxRef.current + 1) % matches.length;
        return;
      }
      const input = inputRef.current?.textContent ?? '';
      if (!completionsRef.current.length) {
        completionsRef.current = complete(input);
        completionIdxRef.current = 0;
      }
      const matches = completionsRef.current;
      if (!matches.length) return;
      setInputValue(matches[completionIdxRef.current]);
      completionIdxRef.current = (completionIdxRef.current + 1) % matches.length;
      return;
    }

    resetCompletion();

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (isProgramRunning) {
        const value = navigateProgramHistory('up');
        if (value !== null) setInputValue(value);
        return;
      }
      const value = navigateHistory('up');
      if (value !== null) setInputValue(value);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (isProgramRunning) {
        const value = navigateProgramHistory('down');
        setInputValue(value ?? '');
        return;
      }
      const value = navigateHistory('down');
      setInputValue(value ?? '');
      return;
    }

    if (event.ctrlKey && event.key === 'c') {
      event.preventDefault();
      if (isProgramRunning) abortProgram();
      setInputValue('');
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const value = inputRef.current?.textContent?.trim() ?? '';
      setInputValue('');
      if (isProgramRunning) {
        submitProgramInput(value, prompt);
        return;
      }
      if (!value) return;
      submitInput(value, prompt);
      return;
    }

    if (isProgramRunning) return;

    if (event.ctrlKey && event.key === 'l') {
      event.preventDefault();
      clearLog();
      return;
    }
  }, [prompt, submitInput, submitProgramInput, abortProgram, isProgramRunning, inputLocked, navigateHistory, navigateProgramHistory, programCompleterRef, setInputValue, clearLog, complete]);

  return (
    <div
      ref={containerRef}
      className={styles.container}
      onClick={() => inputRef.current?.focus()}
    >
      <div className={styles.content}>
        <div className={styles.line}>Last Login: {lastLogin} on Console</div>
        <div className={styles.logLine}>
          Press `help` to see available commands
        </div>
        {log.map(entry => {
          if (entry.type === 'echo') {
            return (
              <div key={entry.id} className={styles.inputLine}>
                <span className={styles.prompt}>{ansiToSpans(entry.prompt)}</span>
                <span className={styles.echoCommand}>{entry.command}</span>
              </div>
            );
          }
          return (
            <div
              key={entry.id}
              className={entry.type === 'error' ? styles.errorLine : styles.outputLine}
            >
              {ansiToSpans(entry.text)}
            </div>
          );
        })}
        {openLine && openLine.cells.length > 0 && (
          <div className={styles.outputLine}>
            {ansiToSpans(renderLine(openLine))}
          </div>
        )}
        <div className={styles.inputLine}>
          <span className={styles.prompt}>{ansiToSpans(programPrompt !== null ? programPrompt : prompt)}</span>
          <div
            ref={inputRef}
            className={styles.input}
            contentEditable={!inputLocked}
            suppressContentEditableWarning
            onKeyDown={handleKeyDown}
          />
        </div>
      </div>
    </div>
  );
};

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
  const [tabList, setTabList] = useState<Tab[]>(() => {
    if (Array.isArray(tabs) && tabs.length > 0) {
      return tabs.map(cfg => ({ id: nanoid(), label: cfg.label, program: cfg.program }));
    }
    return [{ id: nanoid(), label: 'Terminal 1' }];
  });
  const [activeId, setActiveId] = useState<string>(() => tabList[0].id);
  const tabCounter = useRef(2);
  const registry = useRef(new Map<string, AbortController>());
  const teardownTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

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

  const activateTab = useCallback((id: string) => {
    setActiveId(id);
    setTabList(prev => prev.map(t => t.id === id ? { ...t, unread: false } : t));
  }, []);

  const addTab = () => {
    const id = nanoid();
    setTabList(prev => [...prev, { id, label: `Terminal ${tabCounter.current++}` }]);
    activateTab(id);
  };

  const closeTab = (id: string) => {
    if (tabList.length === 1) return;
    const idx = tabList.findIndex(t => t.id === id);
    const next = tabList.filter(t => t.id !== id);
    setTabList(next);
    if (activeId === id) activateTab(next[Math.min(idx, next.length - 1)].id);
    registry.current.get(id)?.abort();
    registry.current.delete(id);
  };

  const handleWrapperKeyDown = useCallback((event: React.KeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key === ',') {
      event.preventDefault();
      setSettingsOpen(o => !o);
    }
  }, []);

  const tabStyle = resolveTabStyle(profile?.tabs);

  const profileTextVars: React.CSSProperties = profile ? {
    '--term-bg': profile.text.background,
    '--term-fg': profile.text.foreground,
    '--term-font-family': profile.text.font.family,
    '--term-font-size': `${profile.text.font.size}px`,
  } : {};

  const tabVars: React.CSSProperties = {
    '--term-tab-height': `${tabStyle.height}px`,
    '--term-tab-font-size': `${tabStyle.fontSize}px`,
    '--term-tab-padding-x': `${tabStyle.paddingX}px`,
  };

  const cssVars: React.CSSProperties = { ...profileTextVars, ...tabVars };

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
        <div className={styles.tabContent}>
          {tabList.map(tab => (
            <div
              key={tab.id}
              className={styles.tabPane}
              style={{ display: tab.id === activeId ? 'block' : 'none' }}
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
                  if (tab.id !== activeId) {
                    setTabList(prev => prev.map(t => t.id === tab.id ? { ...t, unread: true } : t));
                  }
                }}
                onExit={() => closeTab(tab.id)}
              />
            </div>
          ))}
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
export type { TerminalProps, TabConfig, Command, CommandResult, Tree, TerminalProfile, CursorStyle, Program, ProgramCtx, Bus, ShellCommandEvent } from './types';
