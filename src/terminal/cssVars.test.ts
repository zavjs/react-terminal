import { describe, it, expect } from 'vitest';
import { buildCssVars } from './cssVars';
import type { TerminalProfile } from './types';
import type { ResolvedTabStyle } from './tabStyle';

const tabStyle: ResolvedTabStyle = { fontSize: 12, height: 36, paddingX: 14 };

const profile: TerminalProfile = {
  name: 'Basic',
  text: {
    background: '#001122',
    foreground: '#ffffff',
    font: { family: 'Menlo, monospace', size: 14 },
    cursorStyle: 'block',
  },
};

describe('buildCssVars', () => {
  it('emits tab vars with no profile', () => {
    const vars = buildCssVars(undefined, tabStyle);
    expect(vars).toEqual({
      '--term-tab-height': '36px',
      '--term-tab-font-size': '12px',
      '--term-tab-padding-x': '14px',
    });
  });

  it('emits text + tab vars when a profile is provided', () => {
    const vars = buildCssVars(profile, tabStyle);
    expect(vars).toEqual({
      '--term-bg': '#001122',
      '--term-fg': '#ffffff',
      '--term-font-family': 'Menlo, monospace',
      '--term-font-size': '14px',
      '--term-tab-height': '36px',
      '--term-tab-font-size': '12px',
      '--term-tab-padding-x': '14px',
    });
  });

  it('reflects custom tab style values', () => {
    const vars = buildCssVars(profile, { fontSize: 20, height: 60, paddingX: 24 });
    expect(vars['--term-tab-height']).toBe('60px');
    expect(vars['--term-tab-font-size']).toBe('20px');
    expect(vars['--term-tab-padding-x']).toBe('24px');
  });
});
