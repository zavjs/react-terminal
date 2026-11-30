import { useEffect } from 'react';
import type { Dispatch, RefObject } from 'react';
import type { LayoutAction } from '../hooks/layoutReducer';

export const NARROW_WRAPPER_PX = 700;

// Observes the wrapper (not window) so an embedded terminal reacts to
// its own container width.
export const useNarrowWrapper = (
  wrapperRef: RefObject<HTMLElement>,
  dispatch: Dispatch<LayoutAction>,
): void => {
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(entries => {
      const entry = entries[0];
      if (!entry) return;
      const width = entry.contentRect.width;
      if (width <= 0) return;
      dispatch({ type: 'setNarrow', narrow: width < NARROW_WRAPPER_PX });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [wrapperRef, dispatch]);
};
