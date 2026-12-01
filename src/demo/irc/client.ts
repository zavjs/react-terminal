import { nanoid } from 'nanoid';
import type { Program, ProgramCtx, Bus } from '../../terminal';
import { parseLine, formatLine, isServerPrefix, type IrcMessage } from './protocol';
import { createBusTransport, type IrcTransport } from './transport';
import type { IrcEvents } from './events';
import {
  formatPrivmsg, formatNoticeFromNick, formatServerNotice,
  formatJoin, formatPart, formatQuit, formatChannelInfo, formatMode,
  formatTimestamp, dim,
} from './format';

export type IrcClientOptions = {
  nick: string;
  /** Channel joined on connect, including the leading `#`. */
  channel: string;
  /** Cosmetic server name used in the fake connect sequence. */
  server?: string;
  /** Cosmetic host used in the local "joined" line (`nick@host`). Defaults to `server`. */
  host?: string;
  /** Tab title; default: `${BASE} [${channel}]` where BASE is `channel.slice(1).toUpperCase()`. */
  title?: string;
  /** Prompt string. Default: `[<green>channel</green>] <yellow>nick</yellow>> `. */
  prompt?: string;
  /** Message printed on Ctrl-C. When set, Ctrl-C does not abort — it prints this. */
  interruptMessage?: string;
  /** When true, typing `/quit` prints `interruptMessage` instead of disconnecting. */
  trapQuit?: boolean;
  /** Per-nick SGR parameter strings (e.g. `'38;2;0;255;65'`). Falls back to a
   *  stable hash-colour for nicks not listed here. */
  nickColors?: Record<string, string>;
  /** Dim verb rendered between the nick and the message. Defaults below. */
  privmsgVerb?: string;     // default `'says:'`
  noticeVerb?: string;      // default `'receives:'`
  selfVerb?: string;        // default `''` — your own line has no verb
};

const DEFAULT_SERVER = 'ops.mainframe.net';

type RouteInput = {
  msg: IrcMessage;
  myNick: string;
  ts: string;
  nickColors?: Record<string, string>;
  privmsgVerb?: string;
  noticeVerb?: string;
};

/** Pure render: given an inbound IRC message and the client's own nick,
 *  produce the display line to print (or `null` for "don't print"). */
export const renderIncoming = ({ msg, myNick, ts, nickColors, privmsgVerb, noticeVerb }: RouteInput): string | null => {
  const { command, params, prefix } = msg;
  const color = (nick: string) => nickColors?.[nick];
  if (command === 'PRIVMSG') {
    const [, text] = params;
    const from = prefix?.nick ?? '?';
    return formatPrivmsg(from, text ?? '', ts, { color: color(from), verb: privmsgVerb ?? 'says:' });
  }
  if (command === 'NOTICE') {
    const [, text] = params;
    if (isServerPrefix(prefix)) return formatServerNotice(text ?? '');
    const from = prefix?.nick ?? '?';
    return formatNoticeFromNick(from, text ?? '', ts, { color: color(from), verb: noticeVerb ?? 'receives:' });
  }
  if (command === 'JOIN') {
    if (prefix?.nick === myNick) return null;
    return formatJoin(prefix?.nick ?? '?', params[0] ?? '', ts);
  }
  if (command === 'PART') {
    return formatPart(prefix?.nick ?? '?', params[0] ?? '', params[1], ts);
  }
  if (command === 'QUIT') {
    return formatQuit(prefix?.nick ?? '?', params[0] ?? '', ts);
  }
  if (command === 'MODE') {
    const [target, mode] = params;
    return formatMode(prefix?.nick ?? '?', target ?? '', mode, ts);
  }
  if (command === '332') return formatChannelInfo(`${params[1]} topic: ${params[2]}`, ts);
  if (command === '353') return formatChannelInfo(`${params[2]} users: ${params[3]}`, ts);
  // 001, 366 and other numerics are silent — the connect sequence covers them.
  return null;
};

const defaultPrompt = (channel: string, nick: string) =>
  `[\x1b[32m${channel}\x1b[0m] \x1b[33m${nick}\x1b[0m\x1b[1m>\x1b[0m `;

const defaultTitle = (channel: string) =>
  `${channel.replace(/^#/, '').toUpperCase()} [${channel}]`;

export const ircClient = (opts: IrcClientOptions): Program => ({
  name: 'irc',
  async run(ctx: ProgramCtx) {
    const bus = ctx.bus as Bus<IrcEvents>;
    const {
      nick, channel, server = DEFAULT_SERVER, host = server,
      nickColors, privmsgVerb, noticeVerb,
    } = opts;
    const selfVerb = opts.selfVerb ?? '';
    const title = opts.title ?? defaultTitle(channel);
    const promptStr = opts.prompt ?? defaultPrompt(channel, nick);
    ctx.setTitle(title);
    ctx.setPrompt(promptStr);
    ctx.setEcho(false);

    if (opts.interruptMessage) {
      ctx.onInterrupt(() => {
        ctx.print(`${formatTimestamp(new Date())} \x1b[1m\x1b[31m!!! ${opts.interruptMessage}\x1b[0m`);
      });
    }

    const id = nanoid();
    const transport: IrcTransport = createBusTransport(bus, id, 'client');

    transport.onLine((raw) => {
      let msg: IrcMessage;
      try { msg = parseLine(raw); } catch { return; }
      const ts = formatTimestamp(new Date());
      const line = renderIncoming({ msg, myNick: nick, ts, nickColors, privmsgVerb, noticeVerb });
      if (line !== null) ctx.print(line);
    });

    // Cosmetic connect sequence — rendered locally, dim as a whole. The
    // server's 001 is silent (handled implicitly by the names/topic replies
    // that follow the JOIN).
    const srv = (text: string) => ctx.print(dim(`${formatTimestamp(new Date())} -${server}- ${text}`));
    const sys = (text: string) => ctx.print(dim(`${formatTimestamp(new Date())} *** ${text}`));
    srv('*** Looking up your hostname...');
    await ctx.sleep(300);
    srv('*** Found your hostname');
    await ctx.sleep(200);
    srv('*** Checking ident...');
    await ctx.sleep(400);
    srv('*** No ident response');
    await ctx.sleep(150);
    ctx.print('');

    bus.send('irc:connect', { id });
    transport.send(formatLine({ command: 'NICK', params: [nick] }));
    transport.send(formatLine({ command: 'USER', params: [nick, '0', '*', nick] }));
    transport.send(formatLine({ command: 'JOIN', params: [channel] }));

    sys(`${nick} (${nick}@${host}) has joined ${channel}`);
    ctx.print('');

    while (!ctx.signal.aborted) {
      const line = await ctx.prompt();
      const trimmed = line.trim();
      if (!trimmed) continue;

      if (trimmed.startsWith('/')) {
        const [cmd, ...rest] = trimmed.slice(1).split(/\s+/);
        const payload = rest.join(' ');
        const lower = cmd.toLowerCase();
        if (lower === 'me') {
          const ctcp = `\x01ACTION ${payload}\x01`;
          transport.send(formatLine({ command: 'PRIVMSG', params: [channel, ctcp] }));
          ctx.print(formatPrivmsg(nick, ctcp, formatTimestamp(new Date()), {
            color: nickColors?.[nick], verb: selfVerb,
          }));
          continue;
        }
        if (lower === 'quit') {
          if (opts.trapQuit && opts.interruptMessage) {
            ctx.print(`${formatTimestamp(new Date())} \x1b[1m\x1b[31m!!! ${opts.interruptMessage}\x1b[0m`);
            continue;
          }
          const reason = payload || 'leaving';
          // The ircd disconnects on QUIT itself — no need to also emit
          // `irc:disconnect`, which is reserved for tab-teardown callers.
          transport.send(formatLine({ command: 'QUIT', params: [reason] }));
          ctx.exit();
          return;
        }
        continue;
      }

      transport.send(formatLine({ command: 'PRIVMSG', params: [channel, trimmed] }));
      ctx.print(formatPrivmsg(nick, trimmed, formatTimestamp(new Date()), {
        color: nickColors?.[nick], verb: selfVerb,
      }));
    }
  },
});
