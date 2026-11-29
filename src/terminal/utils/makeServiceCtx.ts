import type { ProgramCtx, Bus, Tree } from '../types';
import { abortableSleep } from './abortable';

type ServiceCtxOptions = {
  signal: AbortSignal;
  bus: Bus;
  treeRef: { current: Tree };
};

export function makeServiceCtx({ signal, bus, treeRef }: ServiceCtxOptions): ProgramCtx {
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
    argv: [],
    print: () => {},
    printError: () => {},
    prompt: () => Promise.reject(new Error('services have no stdin')),
    sleep: (ms) => abortableSleep(ms, signal),
    signal,
    get tree() { return treeRef.current; },
    bus: managedBus,
    setPrompt: () => {},
    setEcho: () => {},
    setCompleter: () => {},
    onInterrupt: () => {},
    setTitle: () => {},
  };
}
