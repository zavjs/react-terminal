import { useEffect, useLayoutEffect } from 'react';
import type { Program, Bus, Tree } from '../types';
import { makeServiceCtx } from '../utils/makeServiceCtx';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * Starts each service program exactly once per Terminal mount.
 *
 * Services start **before** any tab program. This hook uses a layout
 * effect so it runs before child panes' passive effects (which launch
 * tab programs). A service that subscribes at the start of its `run()`
 * will therefore catch events sent synchronously at the start of a tab
 * program's `run()`.
 *
 * Services are headless: their ProgramCtx has no stdin (prompt() always
 * rejects) and no-op print/printError, so they communicate only through
 * the shared bus.
 *
 * Start-once guarantee under StrictMode: each service claims a stable
 * `service:N` key in the shared registry on first mount. The StrictMode
 * second-mount finds the key and skips. Terminal's deferred teardown
 * aborts every entry in the registry when the component really unmounts.
 */
export function useBackgroundServices(
  services: Program[] | undefined,
  bus: Bus,
  treeRef: { current: Tree },
  registry: React.MutableRefObject<Map<string, AbortController>>,
) {
  useIsomorphicLayoutEffect(() => {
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
