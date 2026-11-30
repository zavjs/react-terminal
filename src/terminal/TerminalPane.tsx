import { useRef, useEffect, useCallback } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, MutableRefObject } from 'react';
import type { TerminalProps, Program } from './types';
import { useTerminal } from './hooks/useTerminal';
import { ansiToSpans } from './utils/ansi';
import { renderLine } from './utils/output';
import styles from './Terminal.module.css';

export type TerminalPaneProps = TerminalProps & {
  autoStart?: Program;
  tabId?: string;
  registry?: MutableRefObject<Map<string, AbortController>>;
  onTitleChange?: (title: string) => void;
  onOutput?: () => void;
  onExit?: () => void;
  autoFocus?: boolean;
};

export const TerminalPane = (props: TerminalPaneProps) => {
  const { autoStart, tabId, registry, onTitleChange, onOutput, onExit, autoFocus = true, ...terminalProps } = props;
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

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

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

  // Keep the view pinned to the bottom across pane resizes (split divider
  // drag, container width change) and when a hidden pane becomes visible.
  // `scrollHeight` is 0 under `display: none`, so output that arrives while
  // hidden can't be scrolled; this reattaches to the bottom on reveal.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (typeof ResizeObserver === 'undefined') return;
    const AT_BOTTOM_THRESHOLD_PX = 8;
    let wasAtBottom = true;
    const onScroll = () => {
      wasAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < AT_BOTTOM_THRESHOLD_PX;
    };
    const observer = new ResizeObserver(() => {
      if (wasAtBottom) el.scrollTop = el.scrollHeight;
    });
    el.addEventListener('scroll', onScroll);
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, []);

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

  const handleKeyDown = useCallback((event: ReactKeyboardEvent) => {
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
