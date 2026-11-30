import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

// Below this container width, the split collapses to the focused pane
// alone. Keeps `split` state intact so widening restores the layout.
export const NARROW_WRAPPER_PX = 700;

// Tracks whether the terminal's wrapper is below NARROW_WRAPPER_PX using
// a ResizeObserver on the wrapper element (not `window.innerWidth`, so
// embedded terminals react to their container, not the viewport).
export const useNarrowWrapper = (wrapperRef: RefObject<HTMLElement>): boolean => {
  const [isNarrow, setIsNarrow] = useState(false);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(entries => {
      const entry = entries[0];
      if (!entry) return;
      const width = entry.contentRect.width;
      setIsNarrow(width > 0 && width < NARROW_WRAPPER_PX);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [wrapperRef]);

  return isNarrow;
};
