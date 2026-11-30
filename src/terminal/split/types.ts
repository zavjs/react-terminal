import type { Program } from '../types';

export type Tab = {
  id: string;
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
