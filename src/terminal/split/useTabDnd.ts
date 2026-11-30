import { useState } from 'react';
import type { DragEvent as ReactDragEvent, RefObject } from 'react';
import type { Tab, Split } from './types';
import { computeDropZone, type DropZone } from './dropZone';
import { resolveDropAction, type DropAction } from './dropAction';

const DRAG_MIME = 'application/x-term-tab';

type UseTabDndArgs = {
  activeId: string;
  split: Split;
  setActiveId: (id: string) => void;
  setSplit: (next: Split) => void;
  setTabList: (updater: (prev: Tab[]) => Tab[]) => void;
  contentRef: RefObject<HTMLElement>;
};

export type DndTabProps = {
  draggable: true;
  onDragStart: (event: ReactDragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
};

export type DndContentProps = {
  onDragOver: (event: ReactDragEvent<HTMLDivElement>) => void;
  onDragLeave: (event: ReactDragEvent<HTMLDivElement>) => void;
  onDrop: (event: ReactDragEvent<HTMLDivElement>) => void;
};

export type OverlayState = { dropZone: 'left' | 'center' | 'right'; isNoop: boolean };

export type UseTabDndReturn = {
  tabProps: (tabId: string) => DndTabProps;
  contentProps: DndContentProps;
  overlayState: OverlayState | null;
};

const zoneToTarget = (zone: 'left' | 'center' | 'right') =>
  zone === 'left'  ? 'content:left' as const
  : zone === 'right' ? 'content:right' as const
  : 'content:center' as const;

// Tab drag-and-drop: encapsulates the drag state, the event handlers for
// the draggable tabs and the drop target (the content grid), and the
// overlay-preview state. All drag-guard checks read `dataTransfer` rather
// than React state, so a slow React re-render never stalls the drop.
export const useTabDnd = ({
  activeId,
  split,
  setActiveId,
  setSplit,
  setTabList,
  contentRef,
}: UseTabDndArgs): UseTabDndReturn => {
  const [draggedTabId, setDraggedTabId] = useState<string | null>(null);
  const [dropZone, setDropZone] = useState<DropZone>(null);

  const clearDragState = () => {
    setDraggedTabId(null);
    setDropZone(null);
  };

  const applyDropAction = (action: DropAction) => {
    if (action.kind === 'noop') return;
    const nextActive = action.activeId;
    const nextOther = action.split?.other ?? null;
    setActiveId(nextActive);
    setSplit(action.split);
    setTabList(prev => prev.map(t =>
      (t.id === nextActive || (nextOther !== null && t.id === nextOther))
        ? { ...t, unread: false }
        : t,
    ));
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
      setDropZone(computeDropZone(event.clientX, rect));
    },
    onDragLeave: (event) => {
      // Nested children firing dragleave shouldn't clear the overlay —
      // only exits from the content element itself do.
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      setDropZone(null);
    },
    onDrop: (event) => {
      const draggedId = event.dataTransfer.getData(DRAG_MIME);
      if (!draggedId) return;
      event.preventDefault();
      // Recompute from the live pointer; `dropZone` state can lag a frame.
      const zoneNow = contentRef.current
        ? computeDropZone(event.clientX, contentRef.current.getBoundingClientRect())
        : null;
      if (!zoneNow) {
        clearDragState();
        return;
      }
      applyDropAction(resolveDropAction({
        draggedId,
        target: zoneToTarget(zoneNow),
        activeId,
        split,
      }));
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
