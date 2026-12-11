import React, { useState, useCallback, useMemo, useRef } from 'react';
import { nanoid } from 'nanoid';
import type { Tree, LogEntry, TerminalProps, Bus, Program } from '../types';
import { resolveCommands } from '../commands';
import { runCommand } from '../utils/runCommand';
import { parse } from '../utils/lex';
import { useCompletion } from './useCompletion';
import { makeProgramCtx } from '../utils/makeProgramCtx';
import { applyOutput, renderLine, emptyLineState, type LineState } from '../utils/output';
import { createReadySignal } from '../utils/readySignal';

const NOP_BUS: Bus = {
  send: () => {},
  on: () => () => {},
};

type UseTerminalOptions = TerminalProps & {
  onTitleChange?: (title: string) => void;
  onOutput?: () => void;
  onExit?: () => void;
  /** True when this pane begins as an interactive shell (no autoStart program).
   *  Controls whether the `motd` banner is seeded into the initial log. */
  isShellSession?: boolean;
  /** Optional external tree ref. When supplied, every pane under the same
   *  Terminal shares this ref so synchronous back-to-back runs across
   *  tabs see each other's filesystem writes before React commits. */
  externalTreeRef?: React.MutableRefObject<Tree>;
};

const DEFAULT_MOTD = (info: { lastLogin: string }) =>
  `Last Login: ${info.lastLogin} on Console\n\x1b[90mPress \`help\` to see available commands\x1b[0m\n`;

const resolveMotd = (
  motd: TerminalProps['motd'],
  info: { lastLogin: string },
): string | null => {
  if (motd === false) return null;
  if (motd === undefined) return DEFAULT_MOTD(info);
  if (typeof motd === 'function') return motd(info);
  return motd;
};

export const useTerminal = ({
  commands: extraCommands = [],
  username = 'user',
  machineName = 'computer',
  initialTree = {},
  tree: controlledTree,
  onTreeChange,
  onCommand,
  bus: externalBus,
  motd,
  isShellSession = true,
  onTitleChange,
  onOutput,
  onExit,
  externalTreeRef,
}: UseTerminalOptions) => {
  const bus = useMemo(() => externalBus ?? NOP_BUS, [externalBus]);

  const [internalTree, setInternalTree] = useState<Tree>(initialTree);
  const isControlled = useRef(controlledTree !== undefined).current;
  const onTreeChangeRef = useRef(onTreeChange);
  onTreeChangeRef.current = onTreeChange;

  const tree = isControlled ? controlledTree! : internalTree;

  // Synchronous refs for the shell's read-write state. `execute` reads
  // through these so two `run()` calls in the same tick (`mkdir a` then
  // `mkdir b`) see each other's effects instead of both racing on the
  // pre-render tree. React setters fire alongside so paint catches up.
  // When a parent Terminal supplies `externalTreeRef`, every pane shares
  // it — so cross-tab synchronous writes compose instead of overwriting
  // each other.
  const localTreeRef = useRef<Tree>(tree);
  const treeRef = externalTreeRef ?? localTreeRef;
  treeRef.current = tree;
  const cwdRef = useRef<string[]>([]);

  const setTree = useCallback((newTree: Tree) => {
    treeRef.current = newTree;
    if (isControlled) {
      onTreeChangeRef.current?.(newTree);
    } else {
      setInternalTree(newTree);
    }
  }, [isControlled, treeRef]);

  const [cwd, setCwd] = useState<string[]>([]);
  cwdRef.current = cwd;
  const [lastLogin] = useState(() => new Date().toUTCString());
  const [log, setLog] = useState<LogEntry[]>(() => {
    if (!isShellSession) return [];
    const text = resolveMotd(motd, { lastLogin });
    if (text === null) return [];
    return text.split('\n').map(t => ({ id: nanoid(), type: 'output' as const, text: t }));
  });
  const [openLine, setOpenLine] = useState<LineState | null>(null);
  const openLineRef = useRef<LineState | null>(null);
  // The line discipline's edit buffer. React is the source of truth; the
  // contenteditable element is synced to this value via a layout effect in
  // the pane. Enter, Tab completion, history and `run()` all read and write
  // this state, never `textContent`.
  const [line, setLine] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  // `execute` reads history through this ref to stay a stable callback
  // without going stale — paired state keeps the renderer in sync.
  const historyRef = useRef<string[]>([]);
  historyRef.current = history;
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [isProgramRunning, setIsProgramRunning] = useState(false);
  // Synchronous mirror of `isProgramRunning`. Program routing in `run()`
  // can be reached through a promise continuation before the next render
  // commits the state, so the ref — updated exactly at `launchProgram`
  // and at program exit — is what tells the submit path which channel
  // (shell vs program stdin) owns the line *right now*.
  const isProgramRunningRef = useRef(false);
  const [programPrompt, setProgramPrompt] = useState<string | null>(null);
  const [inputLocked, setInputLocked] = useState(false);
  // Synchronous mirror of `inputLocked`, same reasoning as
  // `isProgramRunningRef`: a queued `run()` released through a promise
  // continuation can beat the render that publishes `inputLocked=true`,
  // and must refuse the submission instead of writing to a dead pane.
  const inputLockedRef = useRef(false);
  const echoEnabledRef = useRef(true);
  const interruptHandlerRef = useRef<(() => void) | null>(null);

  const promptResolverRef = useRef<((value: string) => void) | null>(null);
  const inputQueueRef = useRef<string[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);
  // Pane-ready waiters. `notify()` fires at the four ready points (shell
  // prompt back, program prompt, program exit, line handed to a program);
  // `wait(signal)` resolves `true` on notify or `false` on abort.
  const [ready] = useState(createReadySignal);
  const programHistoryRef = useRef<string[]>([]);
  const programHistoryIndexRef = useRef(-1);
  const programCompleterRef = useRef<((input: string) => string[]) | null>(null);

  const allCommands = useMemo(() => resolveCommands(extraCommands), [extraCommands]);

  const prompt = `${machineName}:~${cwd.length ? '/' + cwd.join('/') : ''} ${username}$`;

  const onOutputRef = useRef(onOutput);
  onOutputRef.current = onOutput;

  const onTitleChangeRef = useRef(onTitleChange);
  onTitleChangeRef.current = onTitleChange;

  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;

  // Finalize the current open line into a log entry. No-op if none open.
  // An open line with no visible cells is dropped rather than committed as
  // an empty log row.
  const closeOpenLine = useCallback(() => {
    const open = openLineRef.current;
    if (!open) return;
    openLineRef.current = null;
    setOpenLine(null);
    if (open.cells.length === 0) return;
    const text = renderLine(open);
    setLog(prev => [...prev, { id: nanoid(), type: 'output', text }]);
  }, []);

  const appendLog = useCallback((text: string | string[], type: 'output' | 'error' = 'output') => {
    // Any pending open output is finalized first — never share a line with
    // a line-based entry (error, echo).
    closeOpenLine();
    const entries = (Array.isArray(text) ? text : [text]).map(t => ({
      id: nanoid(),
      type,
      text: t,
    }));
    setLog(prev => [...prev, ...entries]);
    onOutputRef.current?.();
  }, [closeOpenLine]);

  // Byte-stream write path. Processes CR/LF/erase-line semantics through
  // applyOutput, finalizing closed lines into log entries and keeping the
  // trailing open line in a separate slot for in-place updates.
  //
  // The open line is kept after every write (even when it has no visible
  // cells) so its accumulated SGR style carries into the next write — the
  // same way style inherits across `\n`. Visibility is handled at render
  // time; nothing renders when there are no cells.
  const writeOutput = useCallback((chunk: string) => {
    if (!chunk) return;
    const stateIn = openLineRef.current ?? emptyLineState();
    const { closed, open } = applyOutput(stateIn, chunk);

    if (closed.length) {
      const entries = closed.map(line => ({
        id: nanoid(),
        type: 'output' as const,
        text: renderLine(line),
      }));
      setLog(prev => [...prev, ...entries]);
    }

    openLineRef.current = open;
    setOpenLine(open);
    onOutputRef.current?.();
  }, []);

  const launchProgram = useCallback((program: Program, argv: string[], externalAc?: AbortController, opts?: { isFirstProgram?: boolean }) => {
    const ac = externalAc ?? new AbortController();
    abortControllerRef.current = ac;
    inputQueueRef.current = [];
    echoEnabledRef.current = true;
    interruptHandlerRef.current = null;
    programHistoryRef.current = [];
    programHistoryIndexRef.current = -1;
    programCompleterRef.current = null;
    isProgramRunningRef.current = true;
    setIsProgramRunning(true);
    setProgramPrompt('');

    const ctx = makeProgramCtx({
      argv,
      signal: ac.signal,
      appendLog,
      writeOutput,
      promptResolverRef,
      inputQueueRef,
      treeRef,
      bus,
      setProgramPrompt,
      setEchoEnabled: (on) => { echoEnabledRef.current = on; },
      setProgramCompleter: (fn) => { programCompleterRef.current = fn; },
      setInterruptHandler: (handler) => { interruptHandlerRef.current = handler; },
      setTabTitle: (title) => onTitleChangeRef.current?.(title),
      requestExit: () => onExitRef.current?.(),
      onPromptCalled: ready.notify,
    });

    program.run(ctx)
      .catch((err: unknown) => {
        // Stale run: a newer program already owns this pane. Swallow silently.
        if (abortControllerRef.current !== ac) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : String(err);
        appendLog(`${program.name}: ${msg}`, 'error');
      })
      .finally(() => {
        // Stale run: a newer program already owns this pane. Do not reset
        // state or lock input — that belongs to the live run.
        if (abortControllerRef.current !== ac) return;
        // Finalize any line the program left open on exit.
        closeOpenLine();
        abortControllerRef.current = null;
        promptResolverRef.current = null;
        inputQueueRef.current = [];
        echoEnabledRef.current = true;
        interruptHandlerRef.current = null;
        programHistoryRef.current = [];
        programHistoryIndexRef.current = -1;
        programCompleterRef.current = null;
        isProgramRunningRef.current = false;
        setIsProgramRunning(false);
        setProgramPrompt(null);
        if (opts?.isFirstProgram) {
          appendLog('[Process completed]', 'output');
          // Flip the ref before notify so a queued `run()` released by the
          // notify sees the lock on its re-check.
          inputLockedRef.current = true;
          setInputLocked(true);
        }
        // Program exited: any `run()` still waiting for ready after a
        // command that launched this program can resolve now.
        ready.notify();
      });
  }, [appendLog, writeOutput, closeOpenLine, bus, ready]);

  const execute = useCallback((raw: string) => {
    // Read from the refs so successive synchronous `run()` calls (both in
    // a React event handler, before a re-render has a chance to publish
    // the new tree/cwd) see each other's effects — `mkdir a` then
    // `mkdir b` both land, and `cd docs` then `pwd` prints the new path.
    const { command, result, newTree, outputRedirected, redirectError } =
      runCommand(raw, treeRef.current, cwdRef.current, allCommands, historyRef.current);

    if (newTree) setTree(newTree);
    if (result.cwd !== undefined) {
      // Advance the ref synchronously so a follow-up call in the same
      // tick sees the new cwd before React re-renders.
      cwdRef.current = result.cwd;
      setCwd(result.cwd);
    }
    if (result.clear) { setLog([]); openLineRef.current = null; setOpenLine(null); }

    if (redirectError) appendLog(redirectError, 'error');
    else if (!outputRedirected) {
      if (result.output) appendLog(result.output);
      if (result.error) appendLog(result.error, 'error');
    }

    onCommand?.(command, result);

    const argv = parse(raw).argv;
    const cwdStr = '/' + cwdRef.current.join('/');
    const ok = !result.error && !redirectError;
    bus.send('shell:command', { raw, command, argv, cwd: cwdStr, ok });

    if (result.program) {
      launchProgram(result.program, argv);
      // Readiness is published by `launchProgram` (first prompt or exit).
      // Leave the ready waiters pending so they see the right signal.
    } else {
      // No program launched: the shell prompt is already back. Any `run()`
      // call that registered a ready waiter before submit resolves here.
      ready.notify();
    }
  }, [allCommands, appendLog, onCommand, setTree, launchProgram, bus, ready]);

  const submitInput = useCallback((value: string, currentPrompt: string) => {
    closeOpenLine();
    setLog(prev => [...prev, { id: nanoid(), type: 'echo', prompt: currentPrompt, command: value }]);
    setHistory(prev => [...prev, value]);
    setHistoryIndex(-1);
    execute(value);
  }, [execute, closeOpenLine]);

  const submitProgramInput = useCallback((value: string, currentPrompt: string) => {
    if (echoEnabledRef.current) {
      closeOpenLine();
      setLog(prev => [...prev, { id: nanoid(), type: 'echo', prompt: currentPrompt, command: value }]);
    }
    programHistoryRef.current.push(value);
    programHistoryIndexRef.current = -1;
    const resolver = promptResolverRef.current;
    if (resolver) {
      promptResolverRef.current = null;
      resolver(value);
    } else {
      inputQueueRef.current.push(value);
    }
    // The line has been handed off (direct prompt resolution or typeahead).
    // From `run()`'s perspective the pane is ready for the next line now.
    ready.notify();
  }, [closeOpenLine, ready]);

  const navigateProgramHistory = useCallback((dir: 'up' | 'down'): string | null => {
    const h = programHistoryRef.current;
    if (dir === 'up') {
      const newIndex = programHistoryIndexRef.current === -1
        ? h.length - 1
        : Math.max(0, programHistoryIndexRef.current - 1);
      if (h[newIndex] === undefined) return null;
      programHistoryIndexRef.current = newIndex;
      return h[newIndex];
    }
    if (programHistoryIndexRef.current === -1) return null;
    const newIndex = programHistoryIndexRef.current + 1;
    if (newIndex >= h.length) {
      programHistoryIndexRef.current = -1;
      return '';
    }
    programHistoryIndexRef.current = newIndex;
    return h[newIndex];
  }, []);

  const abortProgram = useCallback(() => {
    const handler = interruptHandlerRef.current;
    if (handler) {
      handler();
    } else {
      abortControllerRef.current?.abort();
    }
  }, []);

  const navigateHistory = useCallback((dir: 'up' | 'down'): string | null => {
    if (dir === 'up') {
      const newIndex = historyIndex === -1 ? history.length - 1 : Math.max(0, historyIndex - 1);
      if (history[newIndex] === undefined) return null;
      setHistoryIndex(newIndex);
      return history[newIndex];
    }
    if (historyIndex === -1) return null;
    const newIndex = historyIndex + 1;
    if (newIndex >= history.length) {
      setHistoryIndex(-1);
      return '';
    }
    setHistoryIndex(newIndex);
    return history[newIndex];
  }, [history, historyIndex]);

  const clearLog = useCallback(() => {
    setLog([]);
    openLineRef.current = null;
    setOpenLine(null);
  }, []);
  const { complete } = useCompletion(tree, cwd, allCommands);

  return {
    log,
    openLine,
    lastLogin,
    prompt,
    programPrompt,
    inputLocked,
    line,
    setLine,
    waitForNextReady: ready.wait,
    submitInput,
    submitProgramInput,
    abortProgram,
    launchProgram,
    navigateHistory,
    navigateProgramHistory,
    programCompleterRef,
    clearLog,
    complete,
    isProgramRunning,
    isProgramRunningRef,
    inputLockedRef,
    appendLog,
  };
};
