import type { Dispatch, RefObject, PointerEvent as ReactPointerEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { Split } from './types';
import { SPLIT_RATIO_STEP } from './constants';
import type { LayoutAction } from '../hooks/layoutReducer';

type UseSplitterArgs = {
  split: Split;
  dispatch: Dispatch<LayoutAction>;
  contentRef: RefObject<HTMLElement>;
  /** Fired at pointerdown with the ratio before the drag. Lets consumers
   *  hide intra-drag ratio changes from external observers. */
  onDragStart?: (preRatio: number) => void;
  onDragEnd?: () => void;
};

type UseSplitterReturn = {
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void;
};

export const useSplitter = ({
  split,
  dispatch,
  contentRef,
  onDragStart,
  onDragEnd,
}: UseSplitterArgs): UseSplitterReturn => {
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = split;
    if (!current) return;
    event.preventDefault();
    const content = contentRef.current;
    if (!content) return;
    onDragStart?.(current.ratio);
    let frameHandle = 0;
    let pendingClientX = event.clientX;
    let pendingClientY = event.clientY;
    const applyPending = () => {
      frameHandle = 0;
      const rect = content.getBoundingClientRect();
      const raw = current.direction === 'row'
        ? (pendingClientX - rect.left) / Math.max(1, rect.width)
        : (pendingClientY - rect.top) / Math.max(1, rect.height);
      dispatch({ type: 'setRatio', ratio: raw });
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
      onDragEnd?.();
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
    dispatch({ type: 'setRatio', ratio: split.ratio + delta });
  };

  return { onPointerDown, onKeyDown };
};
