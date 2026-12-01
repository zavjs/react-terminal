import type { Bus } from '../../terminal';

/** A single bi-directional IRC line pipe.
 *  Swap this impl (bus → WebSocket) without touching client or ircd. */
export type IrcTransport = {
  send(line: string): void;
  onLine(fn: (line: string) => void): () => void;
};

export type IrcSide = 'client' | 'server';

/** Build a transport over the shared bus. Each connection id gets two event
 *  channels: `irc:c2s:<id>` (client→server) and `irc:s2c:<id>` (server→client).
 *  Both endpoints route through the same id; one uses `side: 'client'`, the
 *  other `side: 'server'`. */
export const createBusTransport = (
  bus: Bus,
  id: string,
  side: IrcSide,
): IrcTransport => {
  const sendEvent = side === 'client' ? `irc:c2s:${id}` : `irc:s2c:${id}`;
  const recvEvent = side === 'client' ? `irc:s2c:${id}` : `irc:c2s:${id}`;
  return {
    send: (line) => bus.send(sendEvent, line),
    onLine: (fn) =>
      bus.on(recvEvent, (payload) => {
        if (typeof payload === 'string') fn(payload);
      }),
  };
};
