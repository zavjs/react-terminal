import type { TerminalTabsSettings } from './types';
import { clamp } from './utils/clamp';

export const TAB_HEIGHT_MIN = 28;
export const TAB_HEIGHT_MAX = 72;
export const TAB_FONT_SIZE_MIN = 10;
export const TAB_FONT_SIZE_MAX = 28;
export const TAB_FONT_SIZE_DEFAULT = 12;
export const TAB_HEIGHT_FONT_RATIO = 3;
export const TAB_PADDING_X_FONT_RATIO = 1.15;

export type ResolvedTabStyle = {
  fontSize: number;
  height: number;
  paddingX: number;
};

export const resolveTabStyle = (tabsConfig: TerminalTabsSettings | undefined): ResolvedTabStyle => {
  const requestedFontSize = tabsConfig?.fontSize ?? TAB_FONT_SIZE_DEFAULT;
  const fontSize = clamp(requestedFontSize, TAB_FONT_SIZE_MIN, TAB_FONT_SIZE_MAX);
  const derivedHeight = Math.round(fontSize * TAB_HEIGHT_FONT_RATIO);
  const height = clamp(derivedHeight, TAB_HEIGHT_MIN, TAB_HEIGHT_MAX);
  const derivedPaddingX = Math.round(fontSize * TAB_PADDING_X_FONT_RATIO);
  const paddingX = tabsConfig?.paddingX ?? derivedPaddingX;
  return { fontSize, height, paddingX };
};
