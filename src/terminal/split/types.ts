import type { Program } from '../types';

export type Tab = {
  id: string;
  /** Stable public identifier. Comes from `TabConfig.key` or is generated as
   * `tab-<n>` where `n` is the tab's index at seed time, or the next value of
   * the key counter for tabs opened later. Never reused within a session. */
  key: string;
  label: string;
  program?: Program;
  unread?: boolean;
};

/** Split layout: the two visible tabs' ids in slot order. `activeId`
 * (held by the reducer) is always one of these when `split` is set. */
export type Split = {
  first: string;
  second: string;
  direction: 'row' | 'column';
  ratio: number;
} | null;
