import type { Program } from '../types';

export type Tab = {
  id: string;
  label: string;
  program?: Program;
  unread?: boolean;
};

// Layout: single pane, or a split showing two tabs side by side / stacked.
// `activeId` (held in the parent) stays "the focused tab"; `split.other`
// is the second visible tab. `side` says where `other` sits relative to
// the active pane (before = left/above; after = right/below). `ratio` is
// the first track's share of the grid.
export type Split = {
  other: string;
  side: 'before' | 'after';
  direction: 'row' | 'column';
  ratio: number;
} | null;
