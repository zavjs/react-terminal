import type { ReactNode, RefObject } from 'react';
import type { Tab, Split } from './types';
import { SPLIT_RATIO_MIN, SPLIT_RATIO_MAX } from './constants';
import { gridStyleFor, paneAreaFor, splitterAreaFor } from './layout';
import { DropOverlay } from './DropOverlay';
import type { DndContentProps, OverlayState } from './useTabDnd';
import styles from './TabPaneGrid.module.css';

type SplitterHandlers = {
  onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;
};

type Props = {
  tabList: Tab[];
  activeId: string;
  /** Split actually used for rendering. Can be `null` even when the
   * underlying `useTabs.split` is set, e.g. a narrow wrapper collapses
   * to the focused pane while preserving the split state for later. */
  split: Split;
  activateTab: (id: string) => void;
  contentRef: RefObject<HTMLDivElement>;
  splitterHandlers: SplitterHandlers;
  dndContentProps: DndContentProps;
  dndOverlayState: OverlayState | null;
  renderPane: (tab: Tab, isFocused: boolean) => ReactNode;
};

const slotOfFn = (activeId: string, split: Split) => (id: string): 'first' | 'second' | null => {
  if (!split) return id === activeId ? 'first' : null;
  if (split.first === id) return 'first';
  if (split.second === id) return 'second';
  return null;
};

// Panes stay flat siblings of the grid container across every layout.
// Moving a pane into a different parent would reset its DOM state:
// scroll, focus, contentEditable selection, and remount useTerminal.
export const TabPaneGrid = ({
  tabList,
  activeId,
  split,
  activateTab,
  contentRef,
  splitterHandlers,
  dndContentProps,
  dndOverlayState,
  renderPane,
}: Props) => {
  const slotOf = slotOfFn(activeId, split);

  return (
    <div
      ref={contentRef}
      className={styles.tabContent}
      style={gridStyleFor(split)}
      {...dndContentProps}
    >
      {tabList.map(tab => {
        const slot = slotOf(tab.id);
        const isVisible = slot !== null;
        const isFocused = isVisible && tab.id === activeId;
        return (
          <div
            key={tab.id}
            className={styles.paneWrap}
            {...(split && isFocused ? { 'data-focused': '' } : {})}
            style={isVisible ? paneAreaFor(slot!, split) : { display: 'none' }}
            onFocusCapture={() => activateTab(tab.id)}
            onPointerDown={() => activateTab(tab.id)}
          >
            {renderPane(tab, isFocused)}
          </div>
        );
      })}
      <DropOverlay state={dndOverlayState} />
      {split && (
        <div
          className={`${styles.splitter} ${split.direction === 'column' ? styles.splitterColumn : ''}`}
          data-part="splitter"
          role="separator"
          aria-orientation={split.direction === 'row' ? 'vertical' : 'horizontal'}
          aria-valuemin={Math.round(SPLIT_RATIO_MIN * 100)}
          aria-valuemax={Math.round(SPLIT_RATIO_MAX * 100)}
          aria-valuenow={Math.round(split.ratio * 100)}
          tabIndex={0}
          style={{
            ...splitterAreaFor(split),
            cursor: split.direction === 'row' ? 'col-resize' : 'row-resize',
          }}
          onPointerDown={splitterHandlers.onPointerDown}
          onKeyDown={splitterHandlers.onKeyDown}
        />
      )}
    </div>
  );
};
