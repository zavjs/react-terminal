import { useEffect } from 'react';
import type { RefObject } from 'react';

const AT_BOTTOM_THRESHOLD_PX = 8;

/** Keep a scrolling container pinned to the bottom. Writes to `scrollTop`
 *  whenever `deps` change (new output appeared), and also re-pins after a
 *  resize when the reader was already at the bottom — `scrollHeight` reads
 *  0 while a pane is `display: none`, so output received while hidden
 *  can't be scrolled at the time.
 *
 *  Reduced motion is not relevant here: `scrollTop` assignment is not an
 *  animation. If smooth-scroll becomes a feature it should live in the
 *  component's own styles, not this hook. */
export const usePinToBottom = (
  containerRef: RefObject<HTMLElement>,
  deps: ReadonlyArray<unknown>,
): void => {
  // Always snap to the bottom when the content under observation changes.
  // Deps are opaque to this hook; the caller decides what counts as "new
  // output".
  useEffect(() => {
    const el = containerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (typeof ResizeObserver === 'undefined') return;
    let wasAtBottom = true;
    const onScroll = () => {
      wasAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < AT_BOTTOM_THRESHOLD_PX;
    };
    const observer = new ResizeObserver(() => {
      if (wasAtBottom) el.scrollTop = el.scrollHeight;
    });
    el.addEventListener('scroll', onScroll);
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, [containerRef]);
};
