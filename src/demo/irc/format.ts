// Pure rendering helpers for an IRC client. Tested without React.

const palette = [31, 32, 33, 34, 35, 36, 91, 92, 93, 94, 95, 96];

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

export const formatPrivmsg = (nick: string, text: string, ts: string): string => {
  const action = text.match(CTCP_ACTION);
  const color = nickColorCode(nick);
  if (action) {
    return `${dim(ts)} \x1b[1m\x1b[${color}m* ${nick}\x1b[0m ${action[1]}`;
  }
  return `${dim(ts)} \x1b[1m\x1b[${color}m<${nick}>\x1b[0m ${text}`;
};

/** NOTICE from a nick (not a server). Rendered as inbound data with a dim prefix. */
export const formatNoticeFromNick = (nick: string, text: string, ts: string): string =>
  `${dim(ts)} ${dim(`<${nick}> receives:`)} ${text}`;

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
