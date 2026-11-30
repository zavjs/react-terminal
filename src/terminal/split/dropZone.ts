export type DropZone = 'left' | 'center' | 'right' | null;

// Narrow center band — dropping near the middle collapses to the dragged
// tab only (full view). Outside the band splits the pane on the side the
// pointer landed in.
const CENTER_HALF_WIDTH = 0.15;

export const computeDropZone = (clientX: number, rect: DOMRect): DropZone => {
  if (rect.width <= 0) return null;
  if (clientX < rect.left || clientX > rect.right) return null;
  const relative = (clientX - rect.left) / rect.width;
  if (relative < 0.5 - CENTER_HALF_WIDTH) return 'left';
  if (relative > 0.5 + CENTER_HALF_WIDTH) return 'right';
  return 'center';
};
