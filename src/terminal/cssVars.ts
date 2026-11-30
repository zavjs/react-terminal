import type { CSSProperties } from 'react';
import type { TerminalProfile } from './types';
import type { ResolvedTabStyle } from './tabStyle';

export const buildCssVars = (
  profile: TerminalProfile | undefined,
  tabStyle: ResolvedTabStyle,
): CSSProperties => {
  const profileTextVars: CSSProperties = profile ? {
    '--term-bg': profile.text.background,
    '--term-fg': profile.text.foreground,
    '--term-font-family': profile.text.font.family,
    '--term-font-size': `${profile.text.font.size}px`,
  } : {};

  const tabVars: CSSProperties = {
    '--term-tab-height': `${tabStyle.height}px`,
    '--term-tab-font-size': `${tabStyle.fontSize}px`,
    '--term-tab-padding-x': `${tabStyle.paddingX}px`,
  };

  return { ...profileTextVars, ...tabVars };
};
