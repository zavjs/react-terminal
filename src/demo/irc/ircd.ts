import type { Program, Bus } from '../../terminal';
import {
  parseLine, formatLine, nickOf,
  RPL_WELCOME, RPL_TOPIC, RPL_NAMREPLY, RPL_ENDOFNAMES,
} from './protocol';
import { createBusTransport, type IrcTransport } from './transport';

type ChannelMeta = { topic?: string };

export type IrcdOptions = {
  bus: Bus;
  /** Server name used as prefix on server replies (e.g. `ops.mainframe.net`). */
  name?: string;
  /** Pre-created channels and their topics. Channels auto-create on first JOIN too. */
  channels?: Record<string, ChannelMeta>;
};

type Connection = {
  id: string;
  transport: IrcTransport;
  unsub: () => void;
  nick: string | null;
  user: string | null;
  host: string;
  registered: boolean;
};

const DEFAULT_SERVER = 'ops.mainframe.net';

export const createIrcd = (opts: IrcdOptions): Ircd => {
  const { bus, name = DEFAULT_SERVER } = opts;
  const channels = new Map<string, ChannelMeta & { members: Set<string> }>();
  Object.entries(opts.channels ?? {}).forEach(([n, m]) =>
    channels.set(n, { ...m, members: new Set() })
  );
  const conns = new Map<string, Connection>();
  const byNick = new Map<string, string>(); // nick → connection id

  const prefixedHost = (c: Connection) =>
    `${c.nick ?? '?'}!${c.user ?? '?'}@${c.host}`;

  const send = (c: Connection, lineObj: Parameters<typeof formatLine>[0]) => {
    c.transport.send(formatLine(lineObj));
  };

  const sendFromServer = (c: Connection, command: string, params: string[]) =>
    send(c, { prefix: { nick: name }, command, params });

  const sendNumeric = (c: Connection, numeric: string, params: string[]) =>
    sendFromServer(c, numeric, params);

  const channelMembers = (chan: string): Connection[] => {
    const meta = channels.get(chan);
    if (!meta) return [];
    return [...meta.members]
      .map(id => conns.get(id))
      .filter((x): x is Connection => !!x);
  };

  const broadcastToChannel = (
    chan: string,
    line: string,
    opts?: { exclude?: string },
  ) => {
    channelMembers(chan).forEach(member => {
      if (opts?.exclude && member.id === opts.exclude) return;
      member.transport.send(line);
    });
  };

  const sendWelcome = (c: Connection) => {
    sendNumeric(c, RPL_WELCOME, [c.nick!, `welcome to ${name}, ${c.nick}`]);
  };

  const handleRegister = (c: Connection) => {
    if (c.registered || !c.nick || !c.user) return;
    c.registered = true;
    byNick.set(c.nick, c.id);
    sendWelcome(c);
  };

  const handleJoin = (c: Connection, chan: string) => {
    if (!c.registered) return;
    let meta = channels.get(chan);
    if (!meta) {
      meta = { members: new Set() };
      channels.set(chan, meta);
    }
    if (meta.members.has(c.id)) return;
    meta.members.add(c.id);
    const joinLine = formatLine({
      prefix: { nick: c.nick!, user: c.user!, host: c.host },
      command: 'JOIN',
      params: [chan],
    });
    broadcastToChannel(chan, joinLine);
    if (meta.topic) sendNumeric(c, RPL_TOPIC, [c.nick!, chan, meta.topic]);
    const names = channelMembers(chan).map(m => m.nick!).join(' ');
    sendNumeric(c, RPL_NAMREPLY, [c.nick!, '=', chan, names]);
    sendNumeric(c, RPL_ENDOFNAMES, [c.nick!, chan, 'End of /NAMES list']);
  };

  const handlePart = (c: Connection, chan: string, reason?: string) => {
    const meta = channels.get(chan);
    if (!meta || !meta.members.has(c.id)) return;
    const partLine = formatLine({
      prefix: { nick: c.nick!, user: c.user!, host: c.host },
      command: 'PART',
      params: reason ? [chan, reason] : [chan],
    });
    broadcastToChannel(chan, partLine);
    meta.members.delete(c.id);
  };

  const routePrivmsgOrNotice = (c: Connection, command: 'PRIVMSG' | 'NOTICE', target: string, text: string) => {
    const line = formatLine({
      prefix: { nick: c.nick!, user: c.user!, host: c.host },
      command,
      params: [target, text],
    });
    if (target.startsWith('#')) {
      broadcastToChannel(target, line, { exclude: c.id });
      return;
    }
    const targetId = byNick.get(target);
    if (!targetId) return;
    const targetConn = conns.get(targetId);
    targetConn?.transport.send(line);
  };

  const handleQuit = (c: Connection, reason: string) => {
    const quitLine = formatLine({
      prefix: { nick: c.nick ?? c.id, user: c.user ?? '?', host: c.host },
      command: 'QUIT',
      params: [reason],
    });
    const seen = new Set<string>();
    channels.forEach((meta, chan) => {
      if (!meta.members.has(c.id)) return;
      meta.members.delete(c.id);
      channelMembers(chan).forEach(m => seen.add(m.id));
      broadcastToChannel(chan, quitLine);
      void chan;
    });
    if (c.nick) byNick.delete(c.nick);
  };

  const disconnect = (id: string, reason = 'connection closed') => {
    const c = conns.get(id);
    if (!c) return;
    handleQuit(c, reason);
    c.unsub();
    conns.delete(id);
  };

  const handleLine = (c: Connection, raw: string) => {
    let msg;
    try { msg = parseLine(raw); } catch { return; }
    const cmd = msg.command;
    const p = msg.params;
    if (cmd === 'NICK') {
      const next = p[0];
      if (!next) return;
      if (c.nick) byNick.delete(c.nick);
      c.nick = next;
      if (c.registered) byNick.set(next, c.id);
      handleRegister(c);
      return;
    }
    if (cmd === 'USER') {
      c.user = p[0] ?? 'unknown';
      handleRegister(c);
      return;
    }
    if (cmd === 'JOIN') {
      p[0]?.split(',').forEach(chan => handleJoin(c, chan));
      return;
    }
    if (cmd === 'PART') {
      const [chans, reason] = p;
      chans?.split(',').forEach(chan => handlePart(c, chan, reason));
      return;
    }
    if (cmd === 'PRIVMSG' || cmd === 'NOTICE') {
      const [target, text] = p;
      if (target && text !== undefined) routePrivmsgOrNotice(c, cmd, target, text);
      return;
    }
    if (cmd === 'QUIT') {
      handleQuit(c, p[0] ?? 'quit');
      return;
    }
    if (cmd === 'TOPIC') {
      const [chan, text] = p;
      if (!chan) return;
      const meta = channels.get(chan);
      if (!meta) return;
      if (text !== undefined) {
        meta.topic = text;
        const topicLine = formatLine({
          prefix: { nick: c.nick!, user: c.user!, host: c.host },
          command: 'TOPIC',
          params: [chan, text],
        });
        broadcastToChannel(chan, topicLine);
      } else {
        sendNumeric(c, RPL_TOPIC, [c.nick ?? '*', chan, meta.topic ?? '']);
      }
      return;
    }
    if (cmd === 'MODE') {
      const [target, mode] = p;
      if (!target) return;
      const modeLine = formatLine({
        prefix: { nick: c.nick!, user: c.user!, host: c.host },
        command: 'MODE',
        params: mode !== undefined ? [target, mode] : [target],
      });
      if (target.startsWith('#')) broadcastToChannel(target, modeLine);
      return;
    }
  };

  const acceptConnection = (id: string) => {
    if (conns.has(id)) return;
    const transport = createBusTransport(bus, id, 'server');
    const c: Connection = {
      id,
      transport,
      unsub: () => {},
      nick: null,
      user: null,
      host: `${id}.local`,
      registered: false,
    };
    c.unsub = transport.onLine(line => handleLine(c, line));
    conns.set(id, c);
  };

  /** Server-originated NOTICE: prefix is the server name (not a nick). */
  const serverNotice = (target: string, text: string) => {
    const line = formatLine({
      prefix: { nick: name },
      command: 'NOTICE',
      params: [target, text],
    });
    if (target.startsWith('#')) {
      broadcastToChannel(target, line);
    } else {
      const id = byNick.get(target);
      const conn = id ? conns.get(id) : undefined;
      conn?.transport.send(line);
    }
  };

  const program: Ircd = {
    name: 'ircd',
    acceptConnection,
    serverNotice,
    disconnect,
    async run(ctx) {
      const offConnect = ctx.bus.on('irc:connect', (payload) => {
        const id = (payload as { id?: string } | undefined)?.id;
        if (typeof id === 'string') acceptConnection(id);
      });
      const offDisconnect = ctx.bus.on('irc:disconnect', (payload) => {
        const id = (payload as { id?: string; reason?: string } | undefined)?.id;
        if (typeof id === 'string') disconnect(id, (payload as { reason?: string }).reason);
      });
      try {
        await new Promise<void>((_, reject) => {
          ctx.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
        });
      } finally {
        offConnect();
        offDisconnect();
        conns.forEach(c => c.unsub());
        conns.clear();
        byNick.clear();
      }
    },
  };
  return program;
};

/** The concrete shape the service returns from `createIrcd` — used by tests
 *  and bots that need to drive the server directly (e.g. send a server NOTICE). */
export type Ircd = Program & {
  acceptConnection: (id: string) => void;
  serverNotice: (target: string, text: string) => void;
  disconnect: (id: string, reason?: string) => void;
};
