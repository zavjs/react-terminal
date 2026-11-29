import type { Bus } from '../types';

/**
 * Create a new in-process pub/sub bus.
 *
 * Dispatch iterates over a copy of the handler set, so a handler that
 * unsubscribes during dispatch does not skip siblings. Each handler is
 * wrapped in try/catch so one throwing handler does not abort the others
 * or the sender.
 */
export function createBus<Events extends Record<string, unknown> = Record<string, unknown>>(): Bus<Events> {
  const handlers = new Map<string, Set<(payload?: unknown) => void>>();
  return {
    send(event, payload) {
      const set = handlers.get(event);
      if (!set) return;
      [...set].forEach(h => {
        try { h(payload as unknown); }
        catch (err) { console.error(`bus handler error [${event}]:`, err); }
      });
    },
    on(event, handler) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)!.add(handler as (payload?: unknown) => void);
      return () => { handlers.get(event)?.delete(handler as (payload?: unknown) => void); };
    },
  };
}

/**
 * Wrap a bus so every subscription made through it is automatically
 * removed when `signal` aborts. `send` passes through unchanged.
 */
export function scopeBus<Events extends Record<string, unknown> = Record<string, unknown>>(
  bus: Bus<Events>,
  signal: AbortSignal,
): Bus<Events> {
  const unsubs: Array<() => void> = [];
  signal.addEventListener('abort', () => {
    unsubs.forEach(u => u());
    unsubs.length = 0;
  }, { once: true });

  return {
    send: (event, payload) => bus.send(event, payload),
    on: (event, handler) => {
      const unsub = bus.on(event, handler);
      unsubs.push(unsub);
      return unsub;
    },
  };
}
