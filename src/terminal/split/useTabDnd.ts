import { useState } from 'react';
import type { Dispatch, DragEvent as ReactDragEvent, RefObject } from 'react';
import type { Split } from './types';
import { computeDropZone, type DropZone } from './dropZone';
import { resolveDropAction, type DropTarget } from './dropAction';
import type { LayoutAction } from '../hooks/layoutReducer';

const DRAG_MIME = 'application/x-term-tab';

type UseTabDndArgs = {
  activeId: string;
  split: Split;
  dispatch: Dispatch<LayoutAction>;
  contentRef: RefObject<HTMLElement>;
  /** When false, drag handlers become no-ops (narrow container). */
  enabled: boolean;
};

export type DndTabProps = {
  draggable: boolean;
  onDragStart: (event: ReactDragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
};

export type DndContentProps = {
  onDragOver: (event: ReactDragEvent<HTMLDivElement>) => void;
  onDragLeave: (event: ReactDragEvent<HTMLDivElement>) => void;
  onDrop: (event: ReactDragEvent<HTMLDivElement>) => void;
};

export type ActiveZone = 'left' | 'right' | 'top' | 'bottom' | 'center';
export type OverlayState = { dropZone: ActiveZone; isNoop: boolean };

export type UseTabDndReturn = {
  tabProps: (tabId: string) => DndTabProps;
  contentProps: DndContentProps;
  overlayState: OverlayState | null;
};

const ZONE_TARGET = new Map<ActiveZone, DropTarget>([
  ['left',   'content:left'],
  ['right',  'content:right'],
  ['top',    'content:top'],
  ['bottom', 'content:bottom'],
  ['center', 'content:center'],
]);

const zoneToTarget = (zone: ActiveZone): DropTarget =>
  ZONE_TARGET.get(zone) ?? 'content:center';

const noopTabProps: DndTabProps = {
  draggable: false,
  onDragStart: () => {},
  onDragEnd: () => {},
};

const noopContentProps: DndContentProps = {
  onDragOver: () => {},
  onDragLeave: () => {},
  onDrop: () => {},
};

// Drag guards read `dataTransfer` synchronously — React state hasn't
// updated yet when dragover fires right after dragstart.
export const useTabDnd = ({
  activeId,
  split,
  dispatch,
  contentRef,
  enabled,
}: UseTabDndArgs): UseTabDndReturn => {
  const [draggedTabId, setDraggedTabId] = useState<string | null>(null);
  const [dropZone, setDropZone] = useState<DropZone>(null);

  if (!enabled) {
    return {
      tabProps: () => noopTabProps,
      contentProps: noopContentProps,
      overlayState: null,
    };
  }

  const clearDragState = () => {
    setDraggedTabId(null);
    setDropZone(null);
  };

  const hasOurDragType = (event: ReactDragEvent<HTMLDivElement>): boolean =>
    Array.from(event.dataTransfer.types).includes(DRAG_MIME);

  const tabProps = (tabId: string): DndTabProps => ({
    draggable: true,
    onDragStart: (event) => {
      event.dataTransfer.setData(DRAG_MIME, tabId);
      event.dataTransfer.effectAllowed = 'move';
      setDraggedTabId(tabId);
    },
    onDragEnd: clearDragState,
  });

  const contentProps: DndContentProps = {
    onDragOver: (event) => {
      if (!hasOurDragType(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      if (!contentRef.current) return;
      const rect = contentRef.current.getBoundingClientRect();
      setDropZone(computeDropZone(event.clientX, event.clientY, rect));
    },
    // Nested children fire dragleave as the cursor crosses them; clear
    // the overlay only when the cursor exits the content element itself.
    onDragLeave: (event) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      setDropZone(null);
    },
    onDrop: (event) => {
      const draggedId = event.dataTransfer.getData(DRAG_MIME);
      if (!draggedId) return;
      event.preventDefault();
      const zoneNow = contentRef.current
        ? computeDropZone(event.clientX, event.clientY, contentRef.current.getBoundingClientRect())
        : null;
      if (!zoneNow) {
        clearDragState();
        return;
      }
      const dropAction = resolveDropAction({
        draggedId,
        target: zoneToTarget(zoneNow),
        activeId,
        split,
      });
      dispatch({ type: 'applyDropAction', action: dropAction });
      clearDragState();
    },
  };

  const overlayState: OverlayState | null = (draggedTabId && dropZone)
    ? {
        dropZone,
        isNoop: resolveDropAction({
          draggedId: draggedTabId,
          target: zoneToTarget(dropZone),
          activeId,
          split,
        }).kind === 'noop',
      }
    : null;

  return { tabProps, contentProps, overlayState };
};
