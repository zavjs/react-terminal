import type { ProgramCtx, Tree, Bus } from '../types';
import { abortablePrompt, abortableSleep } from './abortable';
import { scopeBus } from './bus';

type ProgramCtxOptions = {
  argv: string[];
  signal: AbortSignal;
  appendLog: (text: string, type?: 'output' | 'error') => void;
  writeOutput: (chunk: string) => void;
  promptResolverRef: { current: ((value: string) => void) | null };
  inputQueueRef: { current: string[] };
  treeRef: { current: Tree };
  bus: Bus;
  setProgramPrompt: (label: string) => void;
  setEchoEnabled: (on: boolean) => void;
  setProgramCompleter: (fn: ((input: string) => string[]) | null) => void;
  setInterruptHandler: (handler: (() => void) | null) => void;
  setTabTitle: (title: string) => void;
  requestExit: () => void;
  /** Fired every time the program awaits `ctx.prompt()`. The host uses this
   *  to resolve pending `enterLine()` promises as "ready" — the first
   *  prompt after a run means the program is waiting for input, which from
   *  the handle's perspective is the same thing as the shell prompt
   *  coming back. Safe to omit. */
  onPromptCalled?: () => void;
};

export function makeProgramCtx({
  argv,
  signal,
  appendLog,
  writeOutput,
  promptResolverRef,
  inputQueueRef,
  treeRef,
  bus,
  setProgramPrompt,
  setEchoEnabled,
  setProgramCompleter,
  setInterruptHandler,
  setTabTitle,
  requestExit,
  onPromptCalled,
}: ProgramCtxOptions): ProgramCtx {
  const managedBus = scopeBus(bus, signal);

  const OSC_TITLE = /\x1b\]0;([^\x07]*)\x07/g;

  const write = (chunk: string) => {
    const stripped = chunk.replace(OSC_TITLE, (_, title) => { setTabTitle(title); return ''; });
    writeOutput(stripped);
  };

  return {
    argv,
    write,
    print: (text) => write(text + '\n'),
    printError: (text) => appendLog(text, 'error'),
    prompt: (label?) => {
      if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
      if (label !== undefined) setProgramPrompt(label);
      onPromptCalled?.();
      if (inputQueueRef.current.length > 0) {
        return Promise.resolve(inputQueueRef.current.shift()!);
      }
      return abortablePrompt(signal, promptResolverRef);
    },
    sleep: (ms) => abortableSleep(ms, signal),
    signal,
    get tree() { return treeRef.current; },
    bus: managedBus,
    setPrompt: (label) => setProgramPrompt(label),
    setEcho: (on) => setEchoEnabled(on),
    setCompleter: (fn) => setProgramCompleter(fn),
    onInterrupt: (handler) => setInterruptHandler(handler),
    setTitle: (title) => setTabTitle(title),
    exit: () => requestExit(),
  };
}
