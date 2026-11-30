import styles from './DropOverlay.module.css';
import type { OverlayState } from './useTabDnd';

type Props = {
  state: OverlayState | null;
};

export const DropOverlay = ({ state }: Props) => {
  if (!state) return null;
  const className = [
    styles.dropOverlay,
    styles[`dropZone-${state.dropZone}`],
    state.isNoop ? styles.dropOverlayDisabled : '',
  ].filter(Boolean).join(' ');
  return <div className={className} aria-hidden="true" />;
};
