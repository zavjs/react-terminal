// Terminal output pipeline.
//
// A program never edits the screen. It writes bytes to stdout; the terminal
// interprets them. `applyOutput` is the terminal side of that contract: a
// pure state transition from a line of cells + a byte chunk to the new line
// and any lines completed by '\n'.
//
// Supported sequences:
//   \n          — close current line; start a fresh one at col 0
//   \r          — move cursor to col 0 (subsequent writes overwrite)
//   \x1b[K      — erase from col to end of line
//   \x1b[1K     — erase from start of line to col (inclusive)
//   \x1b[2K     — erase the whole line (col is preserved)
//   \x1b[...m   — SGR; accumulates into the cell style for subsequent writes
//   other CSI   — silently skipped (not rendered as text)

export type Cell = { ch: string; style: string };

export type LineState = {
  cells: Cell[];
  col: number;
  style: string;
};

export const emptyLineState = (style = ''): LineState => ({
  cells: [],
  col: 0,
  style,
});

// CSI = ESC '[' then parameter bytes (0x30–0x3F) then exactly one final byte (0x40–0x7E).
const CSI_RE = /^\x1b\[([0-?]*)([@-~])/;

export function applyOutput(prev: LineState, chunk: string): {
  closed: LineState[];
  open: LineState;
} {
  let state: LineState = {
    cells: prev.cells.slice(),
    col: prev.col,
    style: prev.style,
  };
  const closed: LineState[] = [];

  let i = 0;
  while (i < chunk.length) {
    const c = chunk[i];

    if (c === '\n') {
      closed.push(state);
      state = emptyLineState(state.style);
      i++;
      continue;
    }

    if (c === '\r') {
      state.col = 0;
      i++;
      continue;
    }

    if (c === '\x1b' && chunk[i + 1] === '[') {
      const match = CSI_RE.exec(chunk.slice(i));
      if (!match) { i++; continue; }
      const params = match[1];
      const final = match[2];
      const seqLen = match[0].length;

      if (final === 'm') {
        const paramStr = params === '' ? '0' : params;
        const parts = paramStr.split(';');
        const resetIdx = parts.lastIndexOf('0');
        const hasEmpty = parts.some(p => p === '');
        if (parts.length === 1 && (parts[0] === '0' || parts[0] === '')) {
          state.style = '';
        } else if (resetIdx >= 0 || hasEmpty) {
          // Reset mid-sequence: drop all accumulated style, apply only params
          // after the reset position.
          const boundary = resetIdx >= 0 ? resetIdx : parts.lastIndexOf('');
          const after = parts.slice(boundary + 1);
          state.style = after.length ? `\x1b[${after.join(';')}m` : '';
        } else {
          state.style = state.style + match[0];
        }
      } else if (final === 'K') {
        const p = params === '' ? '0' : params;
        if (p === '0') {
          state.cells = state.cells.slice(0, state.col);
        } else if (p === '1') {
          const cells = state.cells.slice();
          const end = Math.min(state.col + 1, cells.length);
          for (let k = 0; k < end; k++) cells[k] = { ch: ' ', style: cells[k].style };
          state.cells = cells;
        } else if (p === '2') {
          state.cells = [];
        }
      }
      // other CSI finals: silently skip

      i += seqLen;
      continue;
    }

    // Printable (or any other byte): write at col, pad with spaces if col > length.
    const cells = state.cells.slice();
    while (cells.length < state.col) cells.push({ ch: ' ', style: '' });
    cells[state.col] = { ch: c, style: state.style };
    state.cells = cells;
    state.col = state.col + 1;
    i++;
  }

  return { closed, open: state };
}

// Serialize a LineState back to a byte string, emitting SGR only when the
// style changes between adjacent cells. A trailing reset is appended when
// any style was active, so later log entries don't inherit stray color.
export function renderLine(state: LineState): string {
  let out = '';
  let lastStyle = '';
  for (const cell of state.cells) {
    if (cell.style !== lastStyle) {
      if (lastStyle) out += '\x1b[0m';
      out += cell.style;
      lastStyle = cell.style;
    }
    out += cell.ch;
  }
  if (lastStyle) out += '\x1b[0m';
  return out;
}
