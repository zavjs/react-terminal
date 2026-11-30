export const clamp = (value: number, lo: number, hi: number) => {
  if (value < lo) return lo;
  if (value > hi) return hi;
  return value;
};

export const parseClampedInt = (raw: string, lo: number, hi: number, fallback: number) => {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  const rounded = Math.round(parsed);
  return clamp(rounded, lo, hi);
};
