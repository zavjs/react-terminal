/** A `setTimeout` that resolves early when `signal` aborts. Resolves
 *  (never rejects) regardless of outcome, so callers can treat the result
 *  as "waited, now move on" without needing a try/catch around every step. */
export const abortableDelay = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
