import { describe, it, expect } from 'vitest';
import { renderMarkdown } from './markdown';

const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');

describe('renderMarkdown', () => {
  it('h1 renders as a bold white-on-blue banner', () => {
    const out = renderMarkdown('# Hello');
    expect(stripAnsi(out)).toBe('  Hello  ');
    expect(out).toMatch(/\x1b\[1m/);
    expect(out).toContain('\x1b[44m');
  });

  it('h2 renders as bold cyan', () => {
    const out = renderMarkdown('## Section');
    expect(stripAnsi(out)).toBe('Section');
    expect(out).toContain('\x1b[1m');
    expect(out).toContain('\x1b[36m');
  });

  it('h3 renders as bold yellow', () => {
    const out = renderMarkdown('### Subsection');
    expect(stripAnsi(out)).toBe('Subsection');
    expect(out).toContain('\x1b[33m');
  });

  it('**bold** becomes SGR bold', () => {
    const out = renderMarkdown('this is **important**');
    expect(out).toContain('\x1b[1mimportant\x1b[0m');
    expect(stripAnsi(out)).toBe('this is important');
  });

  it('*italic* and _italic_ render with SGR italic', () => {
    expect(renderMarkdown('hello *world*')).toContain('\x1b[3mworld\x1b[0m');
    expect(renderMarkdown('hello _world_')).toContain('\x1b[3mworld\x1b[0m');
  });

  it('inline code `like this` renders cyan and keeps the backticks', () => {
    const out = renderMarkdown('see `const x = 1`');
    expect(out).toContain('\x1b[36m`const x = 1`\x1b[0m');
  });

  it('fenced code blocks: fences stay dim, body is bright cyan with a left bar; inline syntax stays literal', () => {
    const src = '```js\nconst **a** = 1;\n```';
    const lines = renderMarkdown(src).split('\n');
    // Opening and closing fences are dim.
    expect(lines[0]).toMatch(/^\x1b\[2m\x1b\[90m/);
    expect(lines[2]).toMatch(/^\x1b\[2m\x1b\[90m/);
    // Body line has the dim bar prefix + bright cyan content.
    expect(lines[1]).toContain('│');
    expect(lines[1]).toContain('\x1b[96m');
    expect(lines[1]).toContain('**a**');
  });

  it('horizontal rules render dim', () => {
    const out = renderMarkdown('---');
    expect(out).toBe('\x1b[2m\x1b[90m---\x1b[0m');
  });

  it('blockquotes render with a dim `▍` prefix', () => {
    const out = renderMarkdown('> think first');
    expect(stripAnsi(out)).toBe('▍ think first');
    expect(out).toContain('\x1b[2m\x1b[90m');
  });

  it('plain lines pass through unchanged', () => {
    expect(renderMarkdown('nothing fancy here')).toBe('nothing fancy here');
  });
});
