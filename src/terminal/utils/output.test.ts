import { describe, it, expect } from 'vitest';
import { applyOutput, renderLine, emptyLineState } from './output';

const render = (chunks: string[]): { lines: string[]; open: string | null } => {
  let state = emptyLineState();
  const all: string[] = [];
  for (const chunk of chunks) {
    const r = applyOutput(state, chunk);
    all.push(...r.closed.map(renderLine));
    state = r.open;
  }
  const openText = state.cells.length > 0 || state.col > 0 ? renderLine(state) : null;
  return { lines: all, open: openText };
};

describe('applyOutput', () => {
  it('\\r overwrites single char: "a\\rb" -> "b"', () => {
    const { lines, open } = render(['a\rb']);
    expect(lines).toEqual([]);
    expect(open).toBe('b');
  });

  it('\\r overwrites in-place: "abc\\rx" -> "xbc"', () => {
    const { open } = render(['abc\rx']);
    expect(open).toBe('xbc');
  });

  it('\\r + \\x1b[2K erases line, then writes: "abc\\r\\x1b[2Kx" -> "x"', () => {
    const { open } = render(['abc\r\x1b[2Kx']);
    expect(open).toBe('x');
  });

  it('"abc\\x1b[K" after \\r erases to end -> ""', () => {
    const { open } = render(['abc\r\x1b[K']);
    expect(open).toBeNull();
  });

  it('"abc\\x1b[K" at line end is a no-op', () => {
    const { open } = render(['abc\x1b[K']);
    expect(open).toBe('abc');
  });

  it('colored bar redrawn with \\r keeps its colors', () => {
    const { open } = render([
      '\x1b[32m####\x1b[0m',
      '\r\x1b[2K\x1b[33m######\x1b[0m',
    ]);
    expect(open).toContain('\x1b[33m');
    const printable = open!.replace(/\x1b\[[^m]*m/g, '');
    expect(printable).toBe('######');
  });

  it('chunks split mid-line produce one line: "ab" + "c\\n" -> ["abc"]', () => {
    const { lines, open } = render(['ab', 'c\n']);
    expect(lines).toEqual(['abc']);
    expect(open).toBeNull();
  });

  it('splits on \\n into multiple closed lines', () => {
    const { lines, open } = render(['one\ntwo\nthree']);
    expect(lines).toEqual(['one', 'two']);
    expect(open).toBe('three');
  });

  it('\\x1b[1K erases from start to col', () => {
    const { open } = render(['abcdef\r\x1b[1K']);
    // col 0 after \r; \x1b[1K erases from start to col (inclusive) — char at 0
    expect(open).toBe(' bcdef');
  });

  it('skips unknown CSI sequences silently', () => {
    const { open } = render(['\x1b[?25habc\x1b[?25l']);
    expect(open).toBe('abc');
  });

  it('\\x1b[m and \\x1b[0m reset style, preventing unbounded accumulation', () => {
    // 200 frames of colored bar redraws with \r + reset + color should keep
    // the accumulated style bounded and the rendered output proportional to
    // the visible text.
    let state = emptyLineState();
    for (let i = 0; i < 200; i++) {
      const r = applyOutput(state, '\r\x1b[2K\x1b[32m####\x1b[0m');
      state = r.open;
    }
    expect(state.style.length).toBeLessThan(40);
    const rendered = renderLine(state);
    const printable = rendered.replace(/\x1b\[[^m]*m/g, '');
    expect(printable).toBe('####');
    expect(rendered.length).toBeLessThan(40);
  });

  it('bare \\x1b[m resets style to empty', () => {
    const r1 = applyOutput(emptyLineState(), '\x1b[32mA\x1b[mB');
    const cells = r1.open.cells;
    expect(cells[0].style).toContain('\x1b[32m');
    expect(cells[1].style).toBe('');
  });

  it('\\x1b[38;2;R;G;B truecolor with a 0 channel is not a reset', () => {
    const r = applyOutput(emptyLineState(), '\x1b[38;2;255;0;0mred');
    expect(r.open.style).toContain('\x1b[38;2;255;0;0m');
    expect(r.open.cells[0].style).toContain('\x1b[38;2;255;0;0m');
  });

  it('\\x1b[38;5;0m 256-color index 0 keeps prior attributes', () => {
    const r = applyOutput(emptyLineState(), '\x1b[1m\x1b[38;5;0mx');
    expect(r.open.cells[0].style).toContain('\x1b[1m');
    expect(r.open.cells[0].style).toContain('\x1b[38;5;0m');
  });

  it('\\x1b[1;0;32m drops the 1 and keeps only the post-reset params', () => {
    const r = applyOutput(emptyLineState(), '\x1b[1;0;32mG');
    expect(r.open.cells[0].style).not.toContain('\x1b[1');
    expect(r.open.cells[0].style).toBe('\x1b[32m');
  });

  it('inherits SGR style across \\n', () => {
    const { lines } = render(['\x1b[32ma\nb']);
    expect(lines[0]).toContain('\x1b[32m');
    // next line inherits style when writing
    const r = applyOutput(emptyLineState('\x1b[32m'), 'b');
    expect(renderLine(r.open)).toContain('\x1b[32m');
  });
});
