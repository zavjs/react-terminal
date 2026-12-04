import { useSyncExternalStore } from 'react';

/** Reactive media-query subscription. SSR-safe: returns `false` when
 *  `window` is not available. Uses the external-store API so handlers can't
 *  read a stale value — crucial for closing the phone menu the instant the
 *  breakpoint flips. */
const hasMatchMedia = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function';

export const useMediaQuery = (query: string): boolean => {
  const subscribe = (notify: () => void) => {
    if (!hasMatchMedia()) return () => {};
    const mql = window.matchMedia(query);
    mql.addEventListener('change', notify);
    return () => mql.removeEventListener('change', notify);
  };
  const getSnapshot = () =>
    hasMatchMedia() ? window.matchMedia(query).matches : false;
  const getServerSnapshot = () => false;
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
};
