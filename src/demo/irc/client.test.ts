import { describe, it, expect } from 'vitest';
import { renderIncoming } from './client';
import { parseLine } from './protocol';

const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');

const render = (line: string, myNick = 'operative', ts = '[12:00]') =>
  renderIncoming({ msg: parseLine(line), myNick, ts });

describe('renderIncoming', () => {
  it('renders a PRIVMSG as `<nick> text` with the sender nick', () => {
    const out = render(':GH0ST!b@h PRIVMSG #ops :hello operative');
    expect(stripAnsi(out!)).toBe('[12:00] <GH0ST> hello operative');
  });

  it('renders a CTCP ACTION as `* nick action`', () => {
    const out = render(':GH0ST!b@h PRIVMSG #ops :\x01ACTION waves at you\x01');
    expect(stripAnsi(out!)).toBe('[12:00] * GH0ST waves at you');
  });

  it('renders a NOTICE from the server (no user/host) as the raw text — pass-through', () => {
    const out = render(':ops.mainframe.net NOTICE #ops :── mission (1/3) ──');
    expect(out).toBe('── mission (1/3) ──');
  });

  it('renders a NOTICE from a nick with a dim prefix `<nick> receives:`', () => {
    const out = render(':GH0ST!b@h NOTICE #ops :payload chunk');
    expect(stripAnsi(out!)).toBe('[12:00] <GH0ST> receives: payload chunk');
  });

  it('renders JOIN from another user as a system line', () => {
    const out = render(':bob!b@h JOIN #ops');
    expect(stripAnsi(out!)).toBe('[12:00] *** bob has joined #ops');
  });

  it('suppresses JOIN from the client itself (local echo handles it)', () => {
    const out = render(':operative!o@h JOIN #ops');
    expect(out).toBeNull();
  });

  it('is silent on 001 (handled by the cosmetic connect sequence)', () => {
    const out = render(':ops.mainframe.net 001 operative :welcome');
    expect(out).toBeNull();
  });
});
