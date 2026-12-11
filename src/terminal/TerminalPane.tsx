import { useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, FormEvent, MutableRefObject } from 'react';
import type { TerminalProps, Program, Tree } from './types';
import { useTerminal } from './hooks/useTerminal';
import { ansiToSpans } from './utils/ansi';
import { renderLine } from './utils/output';
import { usePinToBottom } from './hooks/usePinToBottom';
import { useProgrammaticRun } from './hooks/useProgrammaticRun';
import type { PaneControllerRegistry } from './hooks/paneControllers';
import styles from './Terminal.module.css';

export type TerminalPaneProps = TerminalProps & {
  autoStart?: Program;
  tabId?: string;
  registry?: MutableRefObject<Map<string, AbortController>>;
  paneControllers?: MutableRefObject<PaneControllerRegistry>;
  /** Shared synchronous tree ref — every pane under one Terminal reads
   *  and writes the same ref so cross-tab back-to-back runs compose. */
  sharedTreeRef?: MutableRefObject<Tree>;
  onTitleChange?: (title: string) => void;
  onOutput?: () => void;
  onExit?: () => void;
  autoFocus?: boolean;
};

const placeCaretAtEnd = (el: HTMLElement): void => {
  const range = document.createRange();
  const sel = window.getSelection();
  range.selectNodeContents(el);
  range.collapse(false);
  sel?.removeAllRanges();
  sel?.addRange(range);
};

export const TerminalPane = (props: TerminalPaneProps) => {
  const { autoStart, tabId, registry, paneControllers, sharedTreeRef, onTitleChange, onOutput, onExit, autoFocus = true, ...terminalProps } = props;
  const {
    log, openLine, prompt, programPrompt, inputLocked,
    line, setLine, waitForNextReady,
    submitInput, submitProgramInput, abortProgram,
    launchProgram, navigateHistory, navigateProgramHistory, programCompleterRef,
    clearLog, complete,
    isProgramRunning, isProgramRunningRef, inputLockedRef,
  } = useTerminal({ ...terminalProps, onTitleChange, onOutput, onExit, isShellSession: !autoStart, externalTreeRef: sharedTreeRef });

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLDivElement>(null);
  const completionsRef = useRef<string[]>([]);
  const completionIdxRef = useRef(0);

  // Keep the contenteditable in sync with `line`. During user typing the
  // browser updates the DOM first and our `onInput` handler mirrors the new
  // value into state — this effect sees no divergence then and skips. On
  // programmatic writes (history, completion, run, Ctrl-U, submit clear) the
  // DOM still holds the previous value, so we overwrite it and park the
  // caret at the end.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    if (el.textContent !== line) {
      el.textContent = line;
      // Only move the caret when this pane already owns focus. Placing a
      // selection inside a background contenteditable can pull focus in
      // some browsers, which would then activate the wrong tab through
      // `onFocusCapture` — defeating a `run()` with `focus: false`, and
      // stealing any selection the visitor had made in another pane.
      if (document.activeElement === el) placeCaretAtEnd(el);
    }
  }, [line]);

  const { cancelActiveRun } = useProgrammaticRun({
    tabId, paneControllers,
    setLine, waitForNextReady,
    submitInput, submitProgramInput,
    prompt, programPrompt,
    isProgramRunningRef, inputLockedRef,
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

  const handleInput = useCallback((event: FormEvent<HTMLDivElement>) => {
    setLine(event.currentTarget.textContent ?? '');
  }, [setLine]);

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
        if (!completionsRef.current.length) {
          completionsRef.current = completer(line);
          completionIdxRef.current = 0;
        }
        const matches = completionsRef.current;
        if (!matches.length) return;
        setLine(matches[completionIdxRef.current]);
        completionIdxRef.current = (completionIdxRef.current + 1) % matches.length;
        return;
      }
      if (!completionsRef.current.length) {
        completionsRef.current = complete(line);
        completionIdxRef.current = 0;
      }
      const matches = completionsRef.current;
      if (!matches.length) return;
      setLine(matches[completionIdxRef.current]);
      completionIdxRef.current = (completionIdxRef.current + 1) % matches.length;
      return;
    }

    resetCompletion();

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (isProgramRunning) {
        const value = navigateProgramHistory('up');
        if (value !== null) setLine(value);
        return;
      }
      const value = navigateHistory('up');
      if (value !== null) setLine(value);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (isProgramRunning) {
        const value = navigateProgramHistory('down');
        setLine(value ?? '');
        return;
      }
      const value = navigateHistory('down');
      setLine(value ?? '');
      return;
    }

    if (event.ctrlKey && event.key === 'c') {
      event.preventDefault();
      if (isProgramRunning) abortProgram();
      setLine('');
      return;
    }

    // Readline-style kill-line-backward: clears the whole edit buffer,
    // matching the first behavior most shells give Ctrl-U.
    if (event.ctrlKey && event.key === 'u') {
      event.preventDefault();
      setLine('');
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const value = line.trim();
      setLine('');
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
  }, [prompt, submitInput, submitProgramInput, abortProgram, isProgramRunning, inputLocked, navigateHistory, navigateProgramHistory, programCompleterRef, line, setLine, clearLog, complete, cancelActiveRun]);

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
            onInput={handleInput}
            onKeyDown={handleKeyDown}
          />
        </div>
      </div>
    </div>
  );
};
