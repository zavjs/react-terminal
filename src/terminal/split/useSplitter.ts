import type { RefObject, PointerEvent as ReactPointerEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { Split } from './types';
import { clampRatio } from './layout';
import { SPLIT_RATIO_STEP } from './constants';

type UseSplitterArgs = {
  split: Split;
  setSplit: (updater: (prev: Split) => Split) => void;
  contentRef: RefObject<HTMLElement>;
};

type UseSplitterReturn = {
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void;
};

// Pointer-drag + arrow-key handlers for the split divider. Uses pointer
// capture + rAF-throttled setState so the ratio tracks the cursor without
// flooding React with per-event re-renders.
export const useSplitter = ({ split, setSplit, contentRef }: UseSplitterArgs): UseSplitterReturn => {
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = split;
    if (!current) return;
    event.preventDefault();
    const content = contentRef.current;
    if (!content) return;
    let frameHandle = 0;
    let pendingClientX = event.clientX;
    let pendingClientY = event.clientY;
    const applyPending = () => {
      frameHandle = 0;
      const rect = content.getBoundingClientRect();
      const raw = current.direction === 'row'
        ? (pendingClientX - rect.left) / Math.max(1, rect.width)
        : (pendingClientY - rect.top) / Math.max(1, rect.height);
      const next = clampRatio(raw);
      setSplit(prev => (prev ? { ...prev, ratio: next } : prev));
    };
    const onMove = (ev: PointerEvent) => {
      pendingClientX = ev.clientX;
      pendingClientY = ev.clientY;
      if (frameHandle) return;
      frameHandle = requestAnimationFrame(applyPending);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (frameHandle) cancelAnimationFrame(frameHandle);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!split) return;
    const deltaByKey: Record<string, number> = split.direction === 'row'
      ? { ArrowLeft: -SPLIT_RATIO_STEP, ArrowRight: SPLIT_RATIO_STEP }
      : { ArrowUp: -SPLIT_RATIO_STEP, ArrowDown: SPLIT_RATIO_STEP };
    const delta = deltaByKey[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    setSplit(prev => (prev ? { ...prev, ratio: clampRatio(prev.ratio + delta) } : prev));
  };

  return { onPointerDown, onKeyDown };
};
