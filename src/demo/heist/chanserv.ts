import { nanoid } from 'nanoid';
import type { Bus, Program } from '../../terminal';
import { createBusTransport } from '../irc/transport';
import { formatLine, parseLine } from '../irc/protocol';
import { renderChecklist, type MissionGoal } from './mission';
import type { HeistEvents, ResumeLink } from './events';
import type { Ircd } from '../irc/ircd';
import { dim, formatTimestamp } from '../irc/format';

export type ChanServOptions = {
  ircd: Ircd;
  /** Channel ChanServ joins and services. Defaults to `#ops`. */
  channel?: string;
  /** Nick that, when it joins the channel, triggers `MODE +sn`. */
  operativeNick?: string;
  /** Nick that, when it quits, triggers the closing `MODE -sn` and the
   *  "channel archived" NOTICE. */
  departingNick?: string;
};

const schedule = (fn: () => Promise<void>) => {
  fn().catch(err => {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    console.error('ChanServ:', err instanceof Error ? err.message : err);
  });
};

/** Service bot that stays in #ops for the whole session:
 *  - locks the channel (`MODE +sn`) once the operative joins,
 *  - holds the post-mission payload until GH0ST QUITs,
 *  - unlocks (`MODE -sn`) and archives the channel,
 *  - posts the final checklist and numeric menu, handling player replies. */
export const createChanServ = ({
  ircd,
  channel = '#ops',
  operativeNick = 'operative',
  departingNick = 'GH0ST',
}: ChanServOptions): Program => ({
  name: 'ChanServ',
  async run(ctx) {
    const bus = ctx.bus as Bus<HeistEvents>;
    const id = nanoid();
    const transport = createBusTransport(bus, id, 'client');

    // Register + join immediately so `-!- Mode #ops [+sn] by ChanServ` fires
    // from a real connection as soon as the operative shows up.
    bus.send('irc:connect', { id });
    transport.send(formatLine({ command: 'NICK', params: ['ChanServ'] }));
    transport.send(formatLine({ command: 'USER', params: ['ChanServ', '0', '*', 'ChanServ'] }));
    transport.send(formatLine({ command: 'JOIN', params: [channel] }));

    const srvNotice = (text: string) => ircd.serverNotice(channel, text);
    const sendMode = (mode: string) =>
      transport.send(formatLine({ command: 'MODE', params: [channel, mode] }));

    let payload: { links: ResumeLink[]; goals: MissionGoal[] } | null = null;
    let menuPosted = false;
    let archived = false;

    const postMenu = (links: ResumeLink[]) => {
      const dimDot = '\x1b[2m\x1b[90m·\x1b[0m';
      const entries = links.map((l, i) => `\x1b[94m${i + 1}\x1b[0m ${l.label.toLowerCase()}`);
      entries.push(`\x1b[94m${links.length + 1}\x1b[0m restart`);
      srvNotice('');
      srvNotice(`tap links above, or reply with a number: ${entries.join(` ${dimDot} `)}`);
      menuPosted = true;
    };

    // Keep the payload for after GH0ST leaves.
    bus.on('heist:mission-complete', (p) => { if (p) payload = p; });

    transport.onLine((raw) => {
      let msg;
      try { msg = parseLine(raw); } catch { return; }
      const from = msg.prefix?.nick;

      // Operative joins → lock the channel (`+sn`), matching the legacy look.
      if (msg.command === 'JOIN' && from === operativeNick) {
        schedule(async () => { await ctx.sleep(50); sendMode('+sn'); });
        return;
      }

      // GH0ST quits → unlock, archive, final checklist, then the menu.
      if (msg.command === 'QUIT' && from === departingNick && !archived) {
        archived = true;
        schedule(async () => {
          await ctx.sleep(400);
          sendMode('-sn');
          await ctx.sleep(300);
          // "channel archived. transmission closed." — rendered dim, same as
          // the legacy SYS() line. Server NOTICEs pass through verbatim, so
          // we pre-format with timestamp + `***`.
          srvNotice(dim(`${formatTimestamp(new Date())} *** channel archived. transmission closed.`));
          await ctx.sleep(400);
          if (payload) {
            renderChecklist(payload.goals).forEach(line => srvNotice(line));
            await ctx.sleep(500);
            if (payload.links.length > 0) postMenu(payload.links);
          }
        });
        return;
      }

      // Operative reply to the menu: digit opens the Nth link, N+1 restarts.
      if (msg.command === 'PRIVMSG' && from === operativeNick && menuPosted && payload) {
        const text = (msg.params[1] ?? '').trim();
        if (!/^[1-9]\d*$/.test(text)) return;
        const n = Number(text);
        const links = payload.links;
        if (n >= 1 && n <= links.length) {
          const chosen = links[n - 1];
          bus.send('heist:open-link', { url: chosen.url });
          schedule(async () => { await ctx.sleep(150); srvNotice(`opening ${chosen.label}...`); });
          return;
        }
        if (n === links.length + 1) {
          schedule(async () => {
            await ctx.sleep(150);
            srvNotice('restarting operation...');
            await ctx.sleep(550);
            bus.send('heist:restart');
          });
        }
      }
    });

    // Service lifetime == signal lifetime. No prompt loop; bus/transport
    // handlers do the work.
    await new Promise<void>((_, reject) => {
      ctx.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    }).catch(() => {});
  },
});
