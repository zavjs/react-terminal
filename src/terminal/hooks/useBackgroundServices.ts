import { useEffect } from 'react';
import type { Program, Bus, Tree } from '../types';
import { makeServiceCtx } from '../utils/makeServiceCtx';

/**
 * Starts each service program exactly once per Terminal mount.
 *
 * Services are headless: their ProgramCtx has no stdin (prompt() always
 * rejects) and no-op print/printError, so they communicate only through
 * the shared bus. They are suited for story-state machines, timers, and
 * anything that reacts to bus events without rendering output directly.
 *
 * Start-once guarantee under StrictMode: each service claims a stable
 * `service:N` key in the shared registry on first mount. The StrictMode
 * second-mount finds the key and skips. The Terminal unmount cleanup
 * aborts every entry in the registry, including service keys, so services
 * are always torn down when Terminal unmounts.
 */
export function useBackgroundServices(
  services: Program[] | undefined,
  bus: Bus,
  treeRef: { current: Tree },
  registry: React.MutableRefObject<Map<string, AbortController>>,
) {
  useEffect(() => {
    if (!services?.length) return;
    services.forEach((svc, i) => {
      const key = `service:${i}`;
      if (registry.current.has(key)) return;
      const ac = new AbortController();
      registry.current.set(key, ac);
      const ctx = makeServiceCtx({ signal: ac.signal, bus, treeRef });
      svc.run(ctx).catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        console.error(`${svc.name}:`, err instanceof Error ? err.message : err);
      });
    });
  // Intentionally empty deps: services start once on mount, not on re-render.
  // Lifetime is managed by the registry, not by this effect's cleanup.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
