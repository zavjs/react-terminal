// Pure rendering helpers for an IRC client. Tested without React.

const palette = [31, 32, 33, 34, 35, 36, 91, 92, 93, 94, 95, 96];

/** Hash-derived SGR colour code, used when a nick isn't in the client's
 *  `nickColors` map. Stable across runs for the same nick. */
export const nickColorCode = (nick: string): number => {
  let h = 0;
  for (let i = 0; i < nick.length; i++) h = ((h * 31) + nick.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
};

export const dim = (text: string) => `\x1b[2m\x1b[90m${text}\x1b[0m`;

export const formatTimestamp = (d: Date): string => {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `[${hh}:${mm}]`;
};

const CTCP_ACTION = /^\x01ACTION (.+)\x01$/;

const colorSgr = (nick: string, override?: string): string =>
  override ? `\x1b[${override}m` : `\x1b[${nickColorCode(nick)}m`;

export type NickLineOptions = {
  /** SGR parameter string overriding the hash-colour (e.g. `38;2;0;255;65`). */
  color?: string;
  /** Rendered dim after the nick, before the text. Empty string omits it. */
  verb?: string;
};

export const formatPrivmsg = (
  nick: string,
  text: string,
  ts: string,
  opts: NickLineOptions = {},
): string => {
  const action = text.match(CTCP_ACTION);
  const color = colorSgr(nick, opts.color);
  if (action) {
    return `${dim(ts)} \x1b[1m${color}* ${nick}\x1b[0m ${action[1]}`;
  }
  const verb = opts.verb ? ` ${dim(opts.verb)}` : '';
  return `${dim(ts)} \x1b[1m${color}<${nick}>\x1b[0m${verb} ${text}`;
};

/** NOTICE from a nick (not a server). Default `verb` is `'receives:'`. */
export const formatNoticeFromNick = (
  nick: string,
  text: string,
  ts: string,
  opts: NickLineOptions = {},
): string => {
  const color = colorSgr(nick, opts.color);
  const verb = opts.verb === '' ? '' : ` ${dim(`${opts.verb ?? 'receives:'}`)}`;
  return `${dim(ts)} \x1b[1m${color}<${nick}>\x1b[0m${verb} ${text}`;
};

/** NOTICE from the server (prefix without user/host). Pass-through — this
 *  lets the server owner emit pre-formatted ANSI lines (e.g. a mission bar). */
export const formatServerNotice = (text: string): string => text;

export const formatJoin = (nick: string, channel: string, ts: string): string =>
  dim(`${ts} *** ${nick} has joined ${channel}`);

export const formatPart = (nick: string, channel: string, reason: string | undefined, ts: string): string =>
  dim(`${ts} *** ${nick} has left ${channel}${reason ? ` (${reason})` : ''}`);

export const formatQuit = (nick: string, reason: string, ts: string): string =>
  dim(`${ts} *** ${nick} has quit (${reason})`);

export const formatChannelInfo = (text: string, ts: string): string =>
  dim(`${ts} ${text}`);

/** `MODE #ops +sn` → `-!- Mode #ops [+sn] by <nick>`, dim. */
export const formatMode = (nick: string, target: string, mode: string | undefined, ts: string): string => {
  const inner = mode ? `[${mode}] ` : '';
  return dim(`${ts} -!- Mode ${target} ${inner}by ${nick}`);
};
