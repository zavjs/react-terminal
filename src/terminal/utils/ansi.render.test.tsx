// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { ansiToSpans } from './ansi';

const wrap = (node: ReturnType<typeof ansiToSpans>) =>
  render(<div>{node}</div>).container;

describe('ansiToSpans anchor coalescing', () => {
  it('a two-color link renders exactly one anchor and one ↗ arrow', () => {
    // `\x1b]8;;…` opens the link; a color change inside doesn't close it.
    const link = '\x1b]8;;https://example.com\x07' +
      '\x1b[31mred\x1b[0m\x1b[32mgreen\x1b[0m' +
      '\x1b]8;;\x07';
    const container = wrap(ansiToSpans(link));
    const anchors = container.querySelectorAll('a');
    expect(anchors.length).toBe(1);
    expect(anchors[0].getAttribute('href')).toBe('https://example.com');
    const arrows = container.textContent?.match(/↗/g) ?? [];
    expect(arrows.length).toBe(1);
    // Both styled runs still render inside the anchor.
    expect(anchors[0].textContent?.replace('↗', '')).toBe('redgreen');
  });

  it('two adjacent links to different URLs each get their own anchor + arrow', () => {
    const text = '\x1b]8;;https://a.example\x07one\x1b]8;;\x07 ' +
      '\x1b]8;;https://b.example\x07two\x1b]8;;\x07';
    const container = wrap(ansiToSpans(text));
    expect(container.querySelectorAll('a').length).toBe(2);
    const arrows = container.textContent?.match(/↗/g) ?? [];
    expect(arrows.length).toBe(2);
  });
});
