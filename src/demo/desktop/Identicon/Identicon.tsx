type Props = {
  /** Rendered edge length in px. Default 15 for the bar, 12 for favicons. */
  size?: number;
  /** Background cell for favicons (12×12 with inset). The bar version omits it. */
  background?: boolean;
  /** Fill color for the identicon cells. Default #CD5C5C — the author's choice. */
  fill?: string;
};

// Mirrors the author's GitHub identicon. Keep in sync if his avatar changes.
const CELLS: ReadonlyArray<[number, number, number, number]> = [
  [0, 0, 1, 1], [4, 0, 1, 1], [0, 1, 5, 1], [1, 2, 3, 1],
  [1, 3, 1, 1], [3, 3, 1, 1], [0, 4, 1, 1], [2, 4, 1, 1], [4, 4, 1, 1],
];

export const Identicon = ({ size = 15, background = false, fill = '#CD5C5C' }: Props) => {
  const viewBox = background ? '0 0 6 6' : '0 0 5 5';
  const offset = background ? 0.5 : 0;
  return (
    <svg
      width={size}
      height={size}
      viewBox={viewBox}
      shapeRendering="crispEdges"
      role="img"
      aria-label="Henri Zavareze"
    >
      {background && <rect x={0} y={0} width={6} height={6} fill="#F0F0F0" />}
      {CELLS.map(([x, y, w, h], i) => (
        <rect key={i} x={x + offset} y={y + offset} width={w} height={h} fill={fill} />
      ))}
    </svg>
  );
};
