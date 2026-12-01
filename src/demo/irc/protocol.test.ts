import { describe, it, expect } from 'vitest';
import { parseLine, formatLine, isServerPrefix } from './protocol';

describe('irc protocol — parseLine', () => {
  it('parses a plain command with no prefix or params', () => {
    expect(parseLine('QUIT')).toEqual({ command: 'QUIT', params: [] });
  });

  it('parses a prefixed command with positional params', () => {
    const msg = parseLine(':ops.mainframe.net 001 operative :welcome');
    expect(msg.prefix).toEqual({ nick: 'ops.mainframe.net', user: undefined, host: undefined });
    expect(msg.command).toBe('001');
    expect(msg.params).toEqual(['operative', 'welcome']);
  });

  it('parses nick!user@host prefixes', () => {
    const msg = parseLine(':GH0ST!bot@ops.mainframe.net PRIVMSG #ops :hey');
    expect(msg.prefix).toEqual({ nick: 'GH0ST', user: 'bot', host: 'ops.mainframe.net' });
    expect(msg.command).toBe('PRIVMSG');
    expect(msg.params).toEqual(['#ops', 'hey']);
  });

  it('preserves spaces and colons inside a trailing param', () => {
    const msg = parseLine(':GH0ST!bot@h PRIVMSG #ops :hello: world  with  spaces');
    expect(msg.params).toEqual(['#ops', 'hello: world  with  spaces']);
  });

  it('upper-cases the command', () => {
    expect(parseLine('privmsg #ops :hi').command).toBe('PRIVMSG');
  });

  it('accepts a leading trailing-only payload', () => {
    // Defensive — sender puts the full remainder in :trailing without a command token.
    expect(() => parseLine(':nick!u@h')).toThrow();
  });
});

describe('irc protocol — formatLine', () => {
  it('round-trips a prefixed PRIVMSG with a trailing message', () => {
    const line = ':GH0ST!bot@ops.mainframe.net PRIVMSG #ops :hello: world  with  spaces';
    const parsed = parseLine(line);
    expect(formatLine(parsed)).toBe(line);
  });

  it('uses trailing form when the last param contains a space', () => {
    expect(formatLine({ command: 'PRIVMSG', params: ['#ops', 'two words'] }))
      .toBe('PRIVMSG #ops :two words');
  });

  it('uses trailing form when the last param starts with a colon', () => {
    expect(formatLine({ command: 'PRIVMSG', params: ['#ops', ':leading'] }))
      .toBe('PRIVMSG #ops ::leading');
  });

  it('emits positional params without a colon when they are token-safe', () => {
    expect(formatLine({ command: 'JOIN', params: ['#ops'] })).toBe('JOIN #ops');
  });

  it('round-trips a numeric reply', () => {
    const line = ':ops.mainframe.net 353 operative = #ops :@GH0ST +operative';
    expect(formatLine(parseLine(line))).toBe(line);
  });
});

describe('isServerPrefix', () => {
  it('true when prefix has only a nick (no !user, no @host)', () => {
    expect(isServerPrefix({ nick: 'ops.mainframe.net' })).toBe(true);
  });
  it('false when prefix has host', () => {
    expect(isServerPrefix({ nick: 'GH0ST', host: 'x' })).toBe(false);
  });
  it('false when prefix has user', () => {
    expect(isServerPrefix({ nick: 'GH0ST', user: 'bot' })).toBe(false);
  });
  it('false when prefix is missing', () => {
    expect(isServerPrefix(undefined)).toBe(false);
  });
});
