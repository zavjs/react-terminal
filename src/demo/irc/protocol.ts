// IRC line protocol (subset of RFC 1459 / 2812).
// Wire form: [:prefix] COMMAND params... [:trailing]
//   prefix = servername | nick[!user][@host]
//   trailing param (prefixed with ':') is the only one allowed to contain spaces.

export type IrcPrefix = {
  nick: string;
  user?: string;
  host?: string;
};

export type IrcMessage = {
  prefix?: IrcPrefix;
  command: string;
  params: string[];
};

export const RPL_WELCOME = '001';
export const RPL_TOPIC = '332';
export const RPL_NAMREPLY = '353';
export const RPL_ENDOFNAMES = '366';

const parsePrefix = (raw: string): IrcPrefix => {
  // host before user (right-to-left).
  let host: string | undefined;
  let user: string | undefined;
  let nick = raw;
  const at = nick.indexOf('@');
  if (at !== -1) {
    host = nick.slice(at + 1);
    nick = nick.slice(0, at);
  }
  const bang = nick.indexOf('!');
  if (bang !== -1) {
    user = nick.slice(bang + 1);
    nick = nick.slice(0, bang);
  }
  return { nick, user, host };
};

/** Parse a single IRC line (no trailing CRLF). Throws on empty/invalid input. */
export const parseLine = (line: string): IrcMessage => {
  if (!line) throw new Error('empty IRC line');
  let rest = line;
  let prefix: IrcPrefix | undefined;
  if (rest.startsWith(':')) {
    const space = rest.indexOf(' ');
    if (space === -1) throw new Error('prefix without command');
    prefix = parsePrefix(rest.slice(1, space));
    rest = rest.slice(space + 1);
  }
  rest = rest.replace(/^\s+/, '');
  const trailingAt = rest.indexOf(' :');
  let head = rest;
  let trailing: string | undefined;
  if (trailingAt !== -1) {
    head = rest.slice(0, trailingAt);
    trailing = rest.slice(trailingAt + 2);
  } else if (rest.startsWith(':')) {
    // The whole remainder is the trailing param (no command).
    head = '';
    trailing = rest.slice(1);
  }
  const tokens = head.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) throw new Error('missing command');
  const command = tokens[0].toUpperCase();
  const params = tokens.slice(1);
  if (trailing !== undefined) params.push(trailing);
  return { prefix, command, params };
};

const formatPrefix = (p: IrcPrefix): string => {
  let out = p.nick;
  if (p.user) out += `!${p.user}`;
  if (p.host) out += `@${p.host}`;
  return out;
};

/** Format a message back to a wire line (no trailing CRLF).
 *  The last param is emitted as trailing (':...') when it contains a space, a colon,
 *  or is empty. All other params must be token-safe. */
export const formatLine = (msg: IrcMessage): string => {
  const parts: string[] = [];
  if (msg.prefix) parts.push(`:${formatPrefix(msg.prefix)}`);
  parts.push(msg.command.toUpperCase());
  const n = msg.params.length;
  msg.params.forEach((p, i) => {
    const needsTrailing = i === n - 1 && (p === '' || /[\s:]/.test(p) || p.startsWith(':'));
    if (needsTrailing) parts.push(`:${p}`);
    else parts.push(p);
  });
  return parts.join(' ');
};

export const nickOf = (msg: IrcMessage): string | undefined => msg.prefix?.nick;

/** True when the prefix identifies a server rather than a user
 *  (no `!user` or `@host` segment). Pure server notices are rendered differently. */
export const isServerPrefix = (p?: IrcPrefix): boolean =>
  !!p && p.user === undefined && p.host === undefined;
