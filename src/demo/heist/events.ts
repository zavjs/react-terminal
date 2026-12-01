import type { ShellCommandEvent } from '../../terminal';

/** Event map for the demo. Passed to `createBus<HeistEvents>()` so every
 *  `bus.send` / `bus.on` payload is checked by the compiler. */
export type HeistEvents = {
  // IRC transport — one connection id, two directions. The server listens on
  // `irc:c2s:${id}`, clients listen on `irc:s2c:${id}`. Payload is a raw line.
  [key: `irc:c2s:${string}`]: string;
  [key: `irc:s2c:${string}`]: string;
  'irc:connect': { id: string };
  'irc:disconnect': { id: string; reason?: string };

  // Shell → listeners. Emitted by the terminal for every command.
  'shell:command': ShellCommandEvent;

  // transfer command handshake (demo-side).
  'transfer:complete': { filename: string; content: string };
  'transfer:ack': { filename: string };
  'transfer:reject': { filename: string };

  // Browser side effects routed through the host (App), never called from a service.
  'heist:open-link': { url: string };
  'heist:restart': undefined;
};
