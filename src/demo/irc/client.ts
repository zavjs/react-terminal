import { nanoid } from 'nanoid';
import type { Program, ProgramCtx } from '../../terminal';
import { parseLine, formatLine, isServerPrefix, type IrcMessage } from './protocol';
import { createBusTransport, type IrcTransport } from './transport';
import {
  formatPrivmsg, formatNoticeFromNick, formatServerNotice,
  formatJoin, formatPart, formatQuit, formatChannelInfo, formatTimestamp,
} from './format';

export type IrcClientOptions = {
  nick: string;
  /** Channel joined on connect, including the leading `#`. */
  channel: string;
  /** Cosmetic server name used in the fake connect sequence. */
  server?: string;
  /** Tab title; default: `${BASE} [${channel}]` where BASE is `channel.slice(1).toUpperCase()`. */
  title?: string;
  /** Prompt string. Default: `[<green>channel</green>] <yellow>nick</yellow>> `. */
  prompt?: string;
  /** Message printed on Ctrl-C. When set, Ctrl-C does not abort — it prints this. */
  interruptMessage?: string;
  /** When true, typing `/quit` prints `interruptMessage` instead of disconnecting. */
  trapQuit?: boolean;
};

const DEFAULT_SERVER = 'ops.mainframe.net';

type RouteInput = {
  msg: IrcMessage;
  myNick: string;
  ts: string;
};

/** Pure render: given an inbound IRC message and the client's own nick,
 *  produce the display line to print (or `null` for "don't print"). */
export const renderIncoming = ({ msg, myNick, ts }: RouteInput): string | null => {
  const { command, params, prefix } = msg;
  if (command === 'PRIVMSG') {
    const [, text] = params;
    return formatPrivmsg(prefix?.nick ?? '?', text ?? '', ts);
  }
  if (command === 'NOTICE') {
    const [, text] = params;
    if (isServerPrefix(prefix)) return formatServerNotice(text ?? '');
    return formatNoticeFromNick(prefix?.nick ?? '?', text ?? '', ts);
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
    const { nick, channel, server = DEFAULT_SERVER } = opts;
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
    const transport: IrcTransport = createBusTransport(ctx.bus, id, 'client');

    transport.onLine((raw) => {
      let msg: IrcMessage;
      try { msg = parseLine(raw); } catch { return; }
      const ts = formatTimestamp(new Date());
      const line = renderIncoming({ msg, myNick: nick, ts });
      if (line !== null) ctx.print(line);
    });

    // Cosmetic connect sequence — rendered locally; the server's 001 is silent.
    const srv = (text: string) => ctx.print(`${formatTimestamp(new Date())} -${server}- ${text}`);
    const sys = (text: string) => ctx.print(formatChannelInfo(`*** ${text}`, formatTimestamp(new Date())));
    srv('\x1b[2m\x1b[90m*** Looking up your hostname...\x1b[0m');
    await ctx.sleep(300);
    srv('\x1b[2m\x1b[90m*** Found your hostname\x1b[0m');
    await ctx.sleep(200);
    srv('\x1b[2m\x1b[90m*** Checking ident...\x1b[0m');
    await ctx.sleep(400);
    srv('\x1b[2m\x1b[90m*** No ident response\x1b[0m');
    await ctx.sleep(150);
    ctx.print('');

    ctx.bus.send('irc:connect', { id });
    transport.send(formatLine({ command: 'NICK', params: [nick] }));
    transport.send(formatLine({ command: 'USER', params: [nick, '0', '*', nick] }));
    transport.send(formatLine({ command: 'JOIN', params: [channel] }));

    sys(`${nick} (${nick}@${server}) has joined ${channel}`);
    ctx.print('');

    let currentChannel = channel;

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
          transport.send(formatLine({ command: 'PRIVMSG', params: [currentChannel, ctcp] }));
          ctx.print(formatPrivmsg(nick, ctcp, formatTimestamp(new Date())));
          continue;
        }
        if (lower === 'join') {
          const next = rest[0];
          if (!next) continue;
          transport.send(formatLine({ command: 'JOIN', params: [next] }));
          currentChannel = next;
          continue;
        }
        if (lower === 'quit') {
          if (opts.trapQuit && opts.interruptMessage) {
            ctx.print(`${formatTimestamp(new Date())} \x1b[1m\x1b[31m!!! ${opts.interruptMessage}\x1b[0m`);
            continue;
          }
          const reason = payload || 'leaving';
          transport.send(formatLine({ command: 'QUIT', params: [reason] }));
          ctx.bus.send('irc:disconnect', { id, reason });
          ctx.exit();
          return;
        }
        continue;
      }

      transport.send(formatLine({ command: 'PRIVMSG', params: [currentChannel, trimmed] }));
      ctx.print(formatPrivmsg(nick, trimmed, formatTimestamp(new Date())));
    }
  },
});
