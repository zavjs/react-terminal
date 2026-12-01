// Terminal output pipeline.
//
// A program never edits the screen. It writes bytes to stdout; the terminal
// interprets them. `applyOutput` is the terminal side of that contract: a
// pure state transition from a line of cells + a byte chunk to the new line
// and any lines completed by '\n'.
//
// Supported sequences:
//   \n              — close current line; start a fresh one at col 0
//   \r              — move cursor to col 0 (subsequent writes overwrite)
//   \x1b[K          — erase from col to end of line
//   \x1b[1K         — erase from start of line to col (inclusive)
//   \x1b[2K         — erase the whole line (col is preserved)
//   \x1b[...m       — SGR; accumulates into the cell style for subsequent writes
//   \x1b]8;;URL(ST) — OSC 8 hyperlink open; subsequent cells carry `link=URL`
//   \x1b]8;;(ST)    — OSC 8 hyperlink close; subsequent cells have no link
//   other CSI / OSC — silently skipped (not rendered as text)
//
// OSC terminators are BEL (0x07) or ST (0x1b\\).

export type Cell = { ch: string; style: string; link?: string };

export type LineState = {
  cells: Cell[];
  col: number;
  style: string;
  /** Active OSC 8 URL applied to each new cell, or undefined for "no link". */
  link?: string;
  /** Partial escape that crossed a chunk boundary. Prepended to the next chunk. */
  pendingEscape?: string;
};

export const emptyLineState = (style = ''): LineState => ({
  cells: [],
  col: 0,
  style,
});

// CSI = ESC '[' then parameter bytes (0x30–0x3F) then exactly one final byte (0x40–0x7E).
const CSI_RE = /^\x1b\[([0-?]*)([@-~])/;

/** Find the end index (exclusive) of an OSC terminator in `s` starting at `from`.
 *  Returns `{ endIndex, terminatorLength }` or null if no terminator found. */
const findOscTerminator = (s: string, from: number): { endIndex: number; terminatorLength: number } | null => {
  for (let i = from; i < s.length; i++) {
    const c = s[i];
    if (c === '\x07') return { endIndex: i, terminatorLength: 1 };
    if (c === '\x1b' && s[i + 1] === '\\') return { endIndex: i, terminatorLength: 2 };
  }
  return null;
};

const parseOsc8 = (payload: string): { kind: 'open'; url: string } | { kind: 'close' } | null => {
  // payload format: `8;<params>;<url>` (params usually empty). URL is everything
  // after the second ';'. An empty URL means close.
  if (!payload.startsWith('8;')) return null;
  const rest = payload.slice(2);
  const semi = rest.indexOf(';');
  if (semi === -1) return null;
  const url = rest.slice(semi + 1);
  if (url === '') return { kind: 'close' };
  return { kind: 'open', url };
};

export function applyOutput(prev: LineState, rawChunk: string): {
  closed: LineState[];
  open: LineState;
} {
  const chunk = (prev.pendingEscape ?? '') + rawChunk;
  let state: LineState = {
    cells: prev.cells.slice(),
    col: prev.col,
    style: prev.style,
    link: prev.link,
  };
  const closed: LineState[] = [];

  let i = 0;
  while (i < chunk.length) {
    const c = chunk[i];

    if (c === '\n') {
      const inheritLink = state.link;
      closed.push(state);
      state = emptyLineState(state.style);
      state.link = inheritLink; // link inherits across \n like SGR style does
      i++;
      continue;
    }

    if (c === '\r') {
      state.col = 0;
      i++;
      continue;
    }

    if (c === '\x1b') {
      const next = chunk[i + 1];
      // ESC alone or ESC-only-so-far → buffer until more arrives.
      if (next === undefined) {
        state.pendingEscape = chunk.slice(i);
        i = chunk.length;
        break;
      }
      if (next === '[') {
        // CSI
        const match = CSI_RE.exec(chunk.slice(i));
        if (!match) {
          // Mid-sequence (no final byte yet) → buffer.
          state.pendingEscape = chunk.slice(i);
          i = chunk.length;
          break;
        }
        const params = match[1];
        const final = match[2];
        const seqLen = match[0].length;

        if (final === 'm') {
          const paramStr = params === '' ? '0' : params;
          const parts = paramStr.split(';');

          // Walk params in order so 38/48 extended-color values (which can be
          // 0) aren't misread as resets. 38;5;N and 48;5;N consume 2 extra
          // slots; 38;2;R;G;B and 48;2;R;G;B consume 4. Only a 0 or empty at a
          // genuine parameter position is a reset — we remember the last one.
          let resetPos = -1;
          let k = 0;
          while (k < parts.length) {
            const p = parts[k];
            if (p === '0' || p === '') { resetPos = k; k++; continue; }
            if (p === '38' || p === '48') {
              const sub = parts[k + 1];
              if (sub === '5') { k += 3; continue; }
              if (sub === '2') { k += 5; continue; }
            }
            k++;
          }

          if (resetPos >= 0) {
            const after = parts.slice(resetPos + 1);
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
            for (let k = 0; k < end; k++) cells[k] = { ...cells[k], ch: ' ' };
            state.cells = cells;
          } else if (p === '2') {
            state.cells = [];
          }
        }
        // other CSI finals: silently skip

        i += seqLen;
        continue;
      }
      if (next === ']') {
        // OSC — ESC ']' <payload> (BEL | ESC '\')
        const term = findOscTerminator(chunk, i + 2);
        if (!term) {
          // Terminator not yet in the buffer — stash and wait for more.
          state.pendingEscape = chunk.slice(i);
          i = chunk.length;
          break;
        }
        const payload = chunk.slice(i + 2, term.endIndex);
        const osc8 = parseOsc8(payload);
        if (osc8) {
          state.link = osc8.kind === 'open' ? osc8.url : undefined;
        }
        // Other OSC families (0 = title, etc.) are handled upstream by the
        // program ctx; strip them here so they don't land in cells.
        i = term.endIndex + term.terminatorLength;
        continue;
      }
      // Unknown ESC escape — drop the ESC byte and continue.
      i++;
      continue;
    }

    // Printable (or any other byte): write at col, pad with spaces if col > length.
    const cells = state.cells.slice();
    while (cells.length < state.col) cells.push({ ch: ' ', style: '' });
    const cell: Cell = { ch: c, style: state.style };
    if (state.link !== undefined) cell.link = state.link;
    cells[state.col] = cell;
    state.cells = cells;
    state.col = state.col + 1;
    i++;
  }

  return { closed, open: state };
}

const OSC8_OPEN = (url: string) => `\x1b]8;;${url}\x07`;
const OSC8_CLOSE = '\x1b]8;;\x07';

// Serialize a LineState back to a byte string, emitting SGR only when the
// style changes between adjacent cells. OSC 8 open/close bracket runs of
// cells that share a link. A trailing reset is appended when any style was
// active, so later log entries don't inherit stray color.
export function renderLine(state: LineState): string {
  let out = '';
  let lastStyle = '';
  let lastLink: string | undefined;
  for (const cell of state.cells) {
    if (cell.link !== lastLink) {
      if (lastLink !== undefined) out += OSC8_CLOSE;
      if (cell.link !== undefined) out += OSC8_OPEN(cell.link);
      lastLink = cell.link;
    }
    if (cell.style !== lastStyle) {
      if (lastStyle) out += '\x1b[0m';
      out += cell.style;
      lastStyle = cell.style;
    }
    out += cell.ch;
  }
  if (lastStyle) out += '\x1b[0m';
  if (lastLink !== undefined) out += OSC8_CLOSE;
  return out;
}
