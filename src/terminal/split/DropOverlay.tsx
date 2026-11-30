import styles from './DropOverlay.module.css';
import type { OverlayState } from './useTabDnd';

type Props = {
  state: OverlayState | null;
};

// Renders the drop-target highlight while a tab drag is live over the
// content grid. Pointer-events off so the drag keeps bubbling to the
// underlying content. Returns null when nothing is being dragged.
export const DropOverlay = ({ state }: Props) => {
  if (!state) return null;
  const className = [
    styles.dropOverlay,
    styles[`dropZone-${state.dropZone}`],
    state.isNoop ? styles.dropOverlayDisabled : '',
  ].filter(Boolean).join(' ');
  return <div className={className} aria-hidden="true" />;
};
