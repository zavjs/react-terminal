import { useRef, useEffect, useCallback } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, MutableRefObject } from 'react';
import type { TerminalProps, Program } from './types';
import { useTerminal } from './hooks/useTerminal';
import { ansiToSpans } from './utils/ansi';
import { renderLine } from './utils/output';
import { setInputText } from './utils/inputDom';
import { usePinToBottom } from './hooks/usePinToBottom';
import { useProgrammaticRun } from './hooks/useProgrammaticRun';
import type { PaneControllerRegistry } from './hooks/paneControllers';
import styles from './Terminal.module.css';

export type TerminalPaneProps = TerminalProps & {
  autoStart?: Program;
  tabId?: string;
  registry?: MutableRefObject<Map<string, AbortController>>;
  paneControllers?: MutableRefObject<PaneControllerRegistry>;
  onTitleChange?: (title: string) => void;
  onOutput?: () => void;
  onExit?: () => void;
  autoFocus?: boolean;
};

export const TerminalPane = (props: TerminalPaneProps) => {
  const { autoStart, tabId, registry, paneControllers, onTitleChange, onOutput, onExit, autoFocus = true, ...terminalProps } = props;
  const {
    log, openLine, prompt, programPrompt, inputLocked,
    submitInput, submitProgramInput, abortProgram,
    launchProgram, navigateHistory, navigateProgramHistory, programCompleterRef,
    clearLog, complete,
    isProgramRunning,
  } = useTerminal({ ...terminalProps, onTitleChange, onOutput, onExit, isShellSession: !autoStart });

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLDivElement>(null);
  const completionsRef = useRef<string[]>([]);
  const completionIdxRef = useRef(0);

  const setInputValue = useCallback((text: string) => {
    const el = inputRef.current;
    if (el) setInputText(el, text);
  }, []);

  const { cancelActiveRun } = useProgrammaticRun({
    tabId, paneControllers,
    setInputValue,
    submitInput, submitProgramInput,
    prompt, programPrompt,
    isProgramRunning, inputLocked,
  });

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  // StrictMode re-runs this effect; the registry check keeps the
  // program from being launched twice.
  useEffect(() => {
    if (!autoStart || !tabId || !registry) return;
    if (registry.current.has(tabId)) return;
    const ac = new AbortController();
    registry.current.set(tabId, ac);
    launchProgram(autoStart, [], ac, { isFirstProgram: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  usePinToBottom(containerRef, [log, openLine]);

  const resetCompletion = () => {
    completionsRef.current = [];
    completionIdxRef.current = 0;
  };

  const handleKeyDown = useCallback((event: ReactKeyboardEvent) => {
    if (inputLocked) return;
    // A user keystroke returns control to the visitor mid-replay. We only
    // tear down the run — the keystroke itself continues through its normal
    // path so what they typed lands in the input alongside any characters
    // already written by the typed replay.
    cancelActiveRun();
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
  }, [prompt, submitInput, submitProgramInput, abortProgram, isProgramRunning, inputLocked, navigateHistory, navigateProgramHistory, programCompleterRef, setInputValue, clearLog, complete, cancelActiveRun]);

  return (
    <div
      ref={containerRef}
      className={styles.container}
      onPointerDown={cancelActiveRun}
      onClick={() => inputRef.current?.focus()}
    >
      <div className={styles.content}>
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
