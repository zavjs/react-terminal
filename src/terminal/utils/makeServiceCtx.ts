import type { ProgramCtx, Bus, Tree } from '../types';
import { abortableSleep } from './abortable';
import { scopeBus } from './bus';

type ServiceCtxOptions = {
  signal: AbortSignal;
  bus: Bus;
  treeRef: { current: Tree };
};

export function makeServiceCtx({ signal, bus, treeRef }: ServiceCtxOptions): ProgramCtx {
  const managedBus = scopeBus(bus, signal);

  return {
    argv: [],
    write: () => {},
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
    exit: () => {},
  };
}
