import { createElement } from 'react';
import type { CSSProperties, ReactNode, MouseEvent } from 'react';
import styles from '../Terminal.module.css';

const FG: Record<number, string> = {
  30: '#2d2d2d', 31: '#cc0000', 32: '#4e9a06', 33: '#c4a000',
  34: '#3465a4', 35: '#75507b', 36: '#06989a', 37: '#d3d7cf',
  90: '#555753', 91: '#ef2929', 92: '#8ae234', 93: '#fce94f',
  94: '#729fcf', 95: '#ad7fa8', 96: '#34e2e2', 97: '#eeeeec',
};

const BG: Record<number, string> = {
  40: '#000000', 41: '#cc0000', 42: '#4e9a06', 43: '#c4a000',
  44: '#3465a4', 45: '#75507b', 46: '#06989a', 47: '#d3d7cf',
};

export type AnsiStyle = {
  color?: string;
  backgroundColor?: string;
  fontWeight?: 'bold';
  textDecoration?: 'underline' | 'line-through';
  opacity?: number;
};

export type AnsiSegment = { text: string; style: AnsiStyle; link?: string };

/** URL schemes that `ansiToSpans` will turn into clickable anchors. Anything
 *  else (including `javascript:` and `data:`) renders as plain text, so an
 *  untrusted program can't exfiltrate data by hyperlinking. */
const SAFE_SCHEME = /^(https?:|mailto:)/i;

const isSafeUrl = (url: string): boolean => SAFE_SCHEME.test(url);

function applyParams(params: number[], style: AnsiStyle): AnsiStyle {
  const next = { ...style };
  let i = 0;
  while (i < params.length) {
    const p = params[i];
    if (p === 0) return {};
    else if (p === 1) next.fontWeight = 'bold';
    else if (p === 2) next.opacity = 0.5;
    else if (p === 4) next.textDecoration = 'underline';
    else if (p === 9) next.textDecoration = 'line-through';
    else if (FG[p] !== undefined) next.color = FG[p];
    else if (BG[p] !== undefined) next.backgroundColor = BG[p];
    else if (p === 38 && params[i + 1] === 2) {
      next.color = `rgb(${params[i + 2] ?? 0},${params[i + 3] ?? 0},${params[i + 4] ?? 0})`;
      i += 4;
    } else if (p === 48 && params[i + 1] === 2) {
      next.backgroundColor = `rgb(${params[i + 2] ?? 0},${params[i + 3] ?? 0},${params[i + 4] ?? 0})`;
      i += 4;
    }
    i++;
  }
  return next;
}

export function parseAnsi(text: string): AnsiSegment[] {
  if (!text.includes('\x1b')) return [{ text, style: {} }];

  const segments: AnsiSegment[] = [];
  let style: AnsiStyle = {};
  let link: string | undefined;
  let i = 0;
  const flush = (end: number, start: number) => {
    const chunk = text.slice(start, end);
    if (chunk) segments.push({ text: chunk, style: { ...style }, link });
  };
  let chunkStart = 0;

  while (i < text.length) {
    const c = text[i];
    if (c !== '\x1b') { i++; continue; }

    if (text[i + 1] === '[') {
      // CSI
      const rest = text.slice(i);
      const m = /^\x1b\[([0-?]*)([@-~])/.exec(rest);
      if (!m) { i++; continue; }
      flush(i, chunkStart);
      if (m[2] === 'm') {
        const paramStr = m[1];
        const params = paramStr ? paramStr.split(';').map(Number) : [0];
        style = applyParams(params, style);
      }
      i += m[0].length;
      chunkStart = i;
      continue;
    }

    if (text[i + 1] === ']') {
      // OSC — payload (BEL | ESC '\')
      let end = -1;
      let termLen = 0;
      for (let j = i + 2; j < text.length; j++) {
        if (text[j] === '\x07') { end = j; termLen = 1; break; }
        if (text[j] === '\x1b' && text[j + 1] === '\\') { end = j; termLen = 2; break; }
      }
      if (end === -1) { i++; continue; }
      flush(i, chunkStart);
      const payload = text.slice(i + 2, end);
      if (payload.startsWith('8;')) {
        const rest = payload.slice(2);
        const semi = rest.indexOf(';');
        if (semi !== -1) {
          const url = rest.slice(semi + 1);
          link = url === '' ? undefined : url;
        }
      }
      i = end + termLen;
      chunkStart = i;
      continue;
    }

    // unknown ESC escape — skip the ESC alone
    i++;
  }

  flush(text.length, chunkStart);
  return segments;
}

const stop = (e: MouseEvent) => { e.stopPropagation(); };

const LINK_ARROW = '↗'; // ↗

export type LinkGroup = { link?: string; segs: AnsiSegment[] };

/** Fold adjacent `AnsiSegment`s that share the same OSC 8 URL (including
 *  `undefined` for "no link") into runs. One group per rendered anchor, so
 *  styled text inside a link ends up under a single `<a>` / `↗`. */
export const groupByLink = (segs: AnsiSegment[]): LinkGroup[] =>
  segs.reduce<LinkGroup[]>((groups, seg) => {
    const last = groups.at(-1);
    if (last && last.link === seg.link) last.segs.push(seg);
    else groups.push({ link: seg.link, segs: [seg] });
    return groups;
  }, []);

const span = (seg: AnsiSegment, key: string) =>
  createElement('span', { key, style: seg.style as CSSProperties }, seg.text);

export function ansiToSpans(text: string): ReactNode {
  const segments = parseAnsi(text);
  if (segments.length === 1 && !segments[0].link && Object.keys(segments[0].style).length === 0) {
    return segments[0].text;
  }

  return groupByLink(segments).flatMap((group, g): ReactNode[] => {
    const spans = group.segs.map((seg, s) => span(seg, `${g}-${s}`));
    if (!group.link || !isSafeUrl(group.link)) return spans;
    return [createElement(
      'a',
      { key: g, href: group.link, className: styles.link, target: '_blank',
        rel: 'noopener noreferrer', onClick: stop, onMouseDown: stop },
      ...spans,
      createElement('span', { key: 'arrow', className: styles.linkArrow, 'aria-hidden': true }, LINK_ARROW),
    )];
  });
}
