import type { TabConfig } from '../types';
import type { Tab } from '../split/types';

/** Advance past any `tab-<n>` already in use, so generated keys never collide
 *  with an explicitly-configured key like `tab-3`. Pure. */
export const nextGeneratedKey = (
  used: ReadonlySet<string>,
  counter: number,
): { key: string; nextCounter: number } => {
  let c = counter;
  let key = `tab-${c}`;
  while (used.has(key)) {
    c++;
    key = `tab-${c}`;
  }
  return { key, nextCounter: c + 1 };
};

type SeededTabInput = Pick<Tab, 'id'> & { cfg?: TabConfig; label: string };

const TAB_N_PATTERN = /^tab-(\d+)$/;
/** Safe counter ceiling. Anything at or above this risks floating-point
 *  stall when the reducer does `counter + 1` (the result equals the input),
 *  which would make addTab repeat the same key forever. One million headroom
 *  below MAX_SAFE_INTEGER is plenty for any real session. */
const SAFE_COUNTER_CEILING = Number.MAX_SAFE_INTEGER - 1_000_000;

/** Highest `n` across any `tab-<n>` key in the iterable, bounded by
 *  SAFE_COUNTER_CEILING. Suffixes above the ceiling are opaque: they stay as
 *  the host's key, but they don't move the counter, because an incremented
 *  counter near MAX_SAFE_INTEGER can no longer advance. Returns -1 if none. */
const highestTabN = (keys: Iterable<string>): number => {
  let max = -1;
  for (const k of keys) {
    const m = TAB_N_PATTERN.exec(k);
    if (!m) continue;
    const n = Number(m[1]);
    if (n > SAFE_COUNTER_CEILING) continue;
    if (n > max) max = n;
  }
  return max;
};

/** Seed a tab list from `TabConfig[]` with collision-proof keys.
 *
 * Rules (match spec section 3.1):
 *  - A configured tab uses `TabConfig.key` when provided, else `tab-<index>`
 *    where index is its position in the original `tabs` array.
 *  - An explicit key appearing twice is kept only on its first occurrence;
 *    later duplicates fall back to generation. Reported in `duplicates`.
 *  - A generated key that would collide with any explicit key advances to the
 *    next free `tab-<n>`.
 *  - `keyCounter` starts past both `inputs.length` and any host-supplied
 *    `tab-<n>`, so `tab-<keyCounter>` at addTab time cannot collide with a
 *    seeded key, live or closed. */
export const seedTabKeys = (
  inputs: readonly SeededTabInput[],
): { tabs: Tab[]; keyCounter: number; duplicates: string[] } => {
  const seenExplicit = new Set<string>();
  const duplicates: string[] = [];
  for (const input of inputs) {
    const explicitKey = input.cfg?.key;
    if (explicitKey === undefined) continue;
    if (seenExplicit.has(explicitKey)) duplicates.push(explicitKey);
    else seenExplicit.add(explicitKey);
  }

  const used = new Set<string>(seenExplicit);
  const consumedExplicit = new Set<string>();

  const tabs: Tab[] = inputs.map((input, idx) => {
    const cfg = input.cfg;
    const explicitKey = cfg?.key;
    let key: string;
    if (explicitKey !== undefined && !consumedExplicit.has(explicitKey)) {
      key = explicitKey;
      consumedExplicit.add(explicitKey);
    } else {
      // Index-based default, with skipping if it would collide.
      const next = nextGeneratedKey(used, idx);
      key = next.key;
    }
    used.add(key);
    return { id: input.id, key, label: input.label, program: cfg?.program };
  });

  const keyCounter = Math.max(inputs.length, highestTabN(used) + 1);
  return { tabs, keyCounter, duplicates };
};
