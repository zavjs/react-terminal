/** A set of one-shot ready waiters. Each `wait(signal)` resolves `true` on
 *  the next `notify()`, `false` if the signal aborts first, or `false`
 *  right away if the signal was already aborted. `notify()` resolves every
 *  current waiter and clears the set. */
export type ReadySignal = {
  notify(): void;
  wait(signal: AbortSignal): Promise<boolean>;
};

export const createReadySignal = (): ReadySignal => {
  const waiters = new Set<() => void>();
  return {
    notify: () => {
      if (!waiters.size) return;
      const fns = Array.from(waiters);
      waiters.clear();
      fns.forEach(fn => fn());
    },
    wait: (signal) => new Promise<boolean>((resolve) => {
      if (signal.aborted) return resolve(false);
      const onAbort = () => {
        waiters.delete(onReady);
        resolve(false);
      };
      const onReady = () => {
        signal.removeEventListener('abort', onAbort);
        resolve(true);
      };
      waiters.add(onReady);
      signal.addEventListener('abort', onAbort, { once: true });
    }),
  };
};
