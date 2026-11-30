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
   * underlying `useTabs.split` is set — e.g. a narrow wrapper collapses
   * to the focused pane while preserving the split state for later. */
  split: Split;
  activateTab: (id: string) => void;
  contentRef: RefObject<HTMLDivElement>;
  splitterHandlers: SplitterHandlers;
  dndContentProps: DndContentProps;
  dndOverlayState: OverlayState | null;
  renderPane: (tab: Tab, isFocused: boolean) => ReactNode;
};

const slotOfFn = (activeId: string, split: Split) => {
  const before = split && split.side === 'before' ? split.other : activeId;
  const after = split ? (split.side === 'after' ? split.other : activeId) : null;
  return (id: string): 'first' | 'second' | null => {
    if (id === before) return 'first';
    if (after !== null && id === after) return 'second';
    return null;
  };
};

// The pane grid: drop target + flat list of panes + optional splitter
// + drop overlay. All panes render as keyed siblings of the same parent
// so switching layouts never re-parents a pane (which would unmount
// useTerminal and discard its log — see split spec §5.1).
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
};
