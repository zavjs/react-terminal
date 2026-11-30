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
  split: Split;
  slotOf: (id: string) => 'first' | 'second' | null;
  activateTab: (id: string) => void;
  contentRef: RefObject<HTMLDivElement>;
  splitterHandlers: SplitterHandlers;
  dndContentProps: DndContentProps;
  dndOverlayState: OverlayState | null;
  renderPane: (tab: Tab, isFocused: boolean) => ReactNode;
};

// The pane grid: drop target + flat list of panes + optional splitter
// + drop overlay. All panes render as keyed siblings of the same parent
// so switching layouts never re-parents a pane (which would unmount
// useTerminal and discard its log — see split spec §5.1).
export const TabPaneGrid = ({
  tabList,
  activeId,
  split,
  slotOf,
  activateTab,
  contentRef,
  splitterHandlers,
  dndContentProps,
  dndOverlayState,
  renderPane,
}: Props) => (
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
          className={`${styles.paneWrap} ${split && isFocused ? styles.paneFocused : ''}`}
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
        className={styles.splitter}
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
