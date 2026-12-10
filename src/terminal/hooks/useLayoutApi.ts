import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { Dispatch, ForwardedRef, MutableRefObject } from 'react';
import { toLayoutSnapshot } from './layoutSnapshot';
import { createTerminalHandle } from './terminalHandle';
import type { LayoutAction, LayoutState } from './layoutReducer';
import type { PaneControllerRegistry } from './paneControllers';
import type { TerminalHandle, TerminalLayout } from '../types';

type Args = {
  state: LayoutState;
  dispatch: Dispatch<LayoutAction>;
  hasTabs: boolean;
  registry: MutableRefObject<Map<string, AbortController>>;
  paneControllers: MutableRefObject<PaneControllerRegistry>;
  onLayoutChange?: (layout: TerminalLayout) => void;
  ref: ForwardedRef<TerminalHandle>;
};

type UseLayoutApiReturn = {
  /** Callbacks passed to `useSplitter` so ratio changes during a drag don't
   *  leak to the public snapshot. One final event fires on pointer release. */
  splitterCallbacks: {
    onDragStart: (preRatio: number) => void;
    onDragEnd: () => void;
  };
};

/** Observable + commandable layout API. Derives a frozen public snapshot,
 *  publishes it through `onLayoutChange`, and exposes the imperative
 *  `TerminalHandle` on the forwarded ref. */
export const useLayoutApi = ({
  state,
  dispatch,
  hasTabs,
  registry,
  paneControllers,
  onLayoutChange,
  ref,
}: Args): UseLayoutApiReturn => {
  const [ratioDrag, setRatioDrag] = useState<{ preRatio: number } | null>(null);

  const splitDirection = state.split?.direction;
  const splitFirst = state.split?.first;
  const splitSecond = state.split?.second;
  const splitRatio = state.split?.ratio;
  const publishedRatio = ratioDrag ? ratioDrag.preRatio : splitRatio;

  const snapshot = useMemo(
    () => toLayoutSnapshot(state, publishedRatio),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      state.tabList,
      state.activeId,
      splitDirection,
      splitFirst,
      splitSecond,
      publishedRatio,
      state.narrow,
    ],
  );

  const onLayoutChangeRef = useRef(onLayoutChange);
  onLayoutChangeRef.current = onLayoutChange;
  useEffect(() => {
    onLayoutChangeRef.current?.(snapshot);
  }, [snapshot]);

  const stateRef = useRef(state);
  stateRef.current = state;
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const dispatchRef = useRef(dispatch);
  dispatchRef.current = dispatch;
  const hasTabsRef = useRef(hasTabs);
  hasTabsRef.current = hasTabs;

  useImperativeHandle(
    ref,
    () => createTerminalHandle({ stateRef, snapshotRef, dispatchRef, hasTabsRef, registry, paneControllers }),
    // The factory reads everything through refs, so it only needs to be
    // constructed once; subsequent renders refresh the refs in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return {
    splitterCallbacks: {
      onDragStart: (preRatio) => setRatioDrag({ preRatio }),
      onDragEnd: () => setRatioDrag(null),
    },
  };
};
