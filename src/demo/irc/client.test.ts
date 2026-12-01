import { describe, it, expect } from 'vitest';
import { renderIncoming } from './client';
import { parseLine } from './protocol';
import { formatPrivmsg, formatNoticeFromNick } from './format';

const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');

const render = (line: string, myNick = 'operative', ts = '[12:00]', extra: Partial<Parameters<typeof renderIncoming>[0]> = {}) =>
  renderIncoming({ msg: parseLine(line), myNick, ts, ...extra });

describe('renderIncoming', () => {
  it('renders a PRIVMSG as `<nick> says: text` by default', () => {
    const out = render(':GH0ST!b@h PRIVMSG #ops :hello operative');
    expect(stripAnsi(out!)).toBe('[12:00] <GH0ST> says: hello operative');
  });

  it('renders a CTCP ACTION as `* nick action`', () => {
    const out = render(':GH0ST!b@h PRIVMSG #ops :\x01ACTION waves at you\x01');
    expect(stripAnsi(out!)).toBe('[12:00] * GH0ST waves at you');
  });

  it('renders a NOTICE from the server (no user/host) as the raw text — pass-through', () => {
    const out = render(':ops.mainframe.net NOTICE #ops :── mission (1/3) ──');
    expect(out).toBe('── mission (1/3) ──');
  });

  it('renders a NOTICE from a nick with a dim `receives:` prefix', () => {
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

  it('renders MODE as `-!- Mode #ops [+sn] by nick`', () => {
    const out = render(':ChanServ!s@h MODE #ops +sn');
    expect(stripAnsi(out!)).toBe('[12:00] -!- Mode #ops [+sn] by ChanServ');
  });

  it('renders the topic (332) as `#ops topic: ...`', () => {
    const out = render(':srv 332 operative #ops :classified operation — eyes only');
    expect(stripAnsi(out!)).toBe('[12:00] #ops topic: classified operation — eyes only');
  });

  it('renders the names list (353) as `#ops users: @GH0ST +operative`', () => {
    const out = render(':srv 353 operative = #ops :@GH0ST +operative');
    expect(stripAnsi(out!)).toBe('[12:00] #ops users: @GH0ST +operative');
  });
});

describe('format parity with pre-refactor NICK helpers', () => {
  // 7bb3437's `NICK_GH0ST` and `NICK_OPS` — reproduced here as the baseline
  // the client must match for the heist look.
  const dim = (t: string) => `\x1b[2m\x1b[90m${t}\x1b[0m`;
  const ts = () => '[12:00]';
  const legacyGh0st = (text: string, verb = 'says:') =>
    `${dim(ts())} \x1b[1m\x1b[38;2;0;255;65m<GH0ST>\x1b[0m ${dim(verb)} ${text}`;
  const legacyOps = (text: string) =>
    `${dim(ts())} \x1b[1m\x1b[33m<operative>\x1b[0m ${text}`;

  it('formatPrivmsg(GH0ST, text) with Matrix green matches the old `says:` line', () => {
    const out = formatPrivmsg('GH0ST', 'hello operative', '[12:00]', { color: '38;2;0;255;65', verb: 'says:' });
    expect(out).toBe(legacyGh0st('hello operative'));
  });

  it('formatPrivmsg(operative, text) with no verb matches the old self line', () => {
    const out = formatPrivmsg('operative', 'copy that', '[12:00]', { color: '33', verb: '' });
    expect(out).toBe(legacyOps('copy that'));
  });

  it('formatNoticeFromNick(GH0ST, text) matches the old `receives:` stream line', () => {
    const out = formatNoticeFromNick('GH0ST', 'payload chunk', '[12:00]', { color: '38;2;0;255;65', verb: 'receives:' });
    expect(out).toBe(legacyGh0st('payload chunk', 'receives:'));
  });
});
