import type { ProgramCtx, Tree, Bus } from '../types';
import { abortablePrompt, abortableSleep } from './abortable';

type ProgramCtxOptions = {
  argv: string[];
  signal: AbortSignal;
  appendLog: (text: string, type?: 'output' | 'error') => void;
  promptResolverRef: { current: ((value: string) => void) | null };
  inputQueueRef: { current: string[] };
  treeRef: { current: Tree };
  bus: Bus;
};

export function makeProgramCtx({
  argv,
  signal,
  appendLog,
  promptResolverRef,
  inputQueueRef,
  treeRef,
  bus,
}: ProgramCtxOptions): ProgramCtx {
  // Track subscriptions so they can be removed automatically when the program exits.
  const busUnsubs: Array<() => void> = [];
  signal.addEventListener('abort', () => {
    busUnsubs.forEach(u => u());
    busUnsubs.length = 0;
  }, { once: true });

  const managedBus: Bus = {
    send: (event, payload) => bus.send(event, payload),
    on: (event, handler) => {
      const unsub = bus.on(event, handler);
      busUnsubs.push(unsub);
      return unsub;
    },
  };

  return {
    argv,
    print: (text) => appendLog(text, 'output'),
    printError: (text) => appendLog(text, 'error'),
    prompt: (label?) => {
      if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
      if (label) appendLog(label, 'output');
      if (inputQueueRef.current.length > 0) {
        return Promise.resolve(inputQueueRef.current.shift()!);
      }
      return abortablePrompt(signal, promptResolverRef);
    },
    sleep: (ms) => abortableSleep(ms, signal),
    signal,
    get tree() { return treeRef.current; },
    bus: managedBus,
  };
}
