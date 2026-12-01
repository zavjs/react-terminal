import type { TerminalProfile } from '../../terminal';
import basic from './basic';
import ocean from './ocean';
import matrix from './matrix';

export const profiles: Record<string, TerminalProfile> = {
  basic,
  ocean,
  matrix,
};

export const defaultProfileKey = 'matrix';
