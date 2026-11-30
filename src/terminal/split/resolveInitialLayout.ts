import type { TabConfig, InitialLayout } from '../types';
import type { Tab, Split } from './types';
import { clampRatio } from './layout';

// Resolve an initial split layout against the seeded tab list once at mount.
// Returns `{ activeId, split }`; falls back to single-pane if any reference
// is unresolvable or `tabs` holds fewer than two entries.
export const resolveInitialLayout = (
  seededTabs: Tab[],
  seededConfigs: TabConfig[] | undefined,
  initialLayout: InitialLayout | undefined,
): { activeId: string; split: Split } => {
  const fallback = { activeId: seededTabs[0].id, split: null };
  if (!initialLayout || seededTabs.length < 2) return fallback;

  const resolve = (ref: string | number): Tab | null => {
    if (typeof ref === 'number') return seededTabs[ref] ?? null;
    const idx = seededConfigs?.findIndex(cfg => cfg.key === ref) ?? -1;
    return idx >= 0 ? seededTabs[idx] : null;
  };

  const first = resolve(initialLayout.panes[0]);
  const second = resolve(initialLayout.panes[1]);
  if (!first || !second || first.id === second.id) return fallback;

  return {
    activeId: first.id,
    split: {
      other: second.id,
      side: 'after',
      direction: initialLayout.direction,
      ratio: clampRatio(initialLayout.ratio ?? 0.5),
    },
  };
};
