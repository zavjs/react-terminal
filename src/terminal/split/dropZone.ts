export type DropZone = 'left' | 'right' | 'top' | 'bottom' | 'center' | null;

// Central area where a drop means "no split". Measured as the minimum
// normalized distance from any edge — a pointer whose closest edge is
// farther than this falls into the center. Expressed in unit coordinates
// so narrow or tall containers keep hittable edge strips.
const CENTER_EDGE_DISTANCE = 0.3;

export const computeDropZone = (
  clientX: number,
  clientY: number,
  rect: DOMRect,
): DropZone => {
  if (rect.width <= 0 || rect.height <= 0) return null;
  if (
    clientX < rect.left || clientX > rect.right ||
    clientY < rect.top || clientY > rect.bottom
  ) return null;

  const x = (clientX - rect.left) / rect.width;
  const y = (clientY - rect.top) / rect.height;
  const distLeft = x;
  const distRight = 1 - x;
  const distTop = y;
  const distBottom = 1 - y;
  const nearest = Math.min(distLeft, distRight, distTop, distBottom);

  if (nearest >= CENTER_EDGE_DISTANCE) return 'center';
  // Ties fall through in this order (horizontal preferred over vertical).
  if (nearest === distLeft) return 'left';
  if (nearest === distRight) return 'right';
  if (nearest === distTop) return 'top';
  return 'bottom';
};
