/** Transport-level events owned by the IRC layer. `createBus<IrcEvents>()`
 *  (or an extending map like HeistEvents) makes every send/subscribe typed. */
export type IrcEvents = {
  // Transport — one connection id, two directions. The server listens on
  // `irc:c2s:${id}`, clients listen on `irc:s2c:${id}`. Payload is a raw line.
  [key: `irc:c2s:${string}`]: string;
  [key: `irc:s2c:${string}`]: string;
  'irc:connect': { id: string };
  'irc:disconnect': { id: string; reason?: string };
};
