// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { createBus } from '../../terminal';
import { createIrcd } from '../irc/ircd';
import { createBusTransport } from '../irc/transport';
import { parseLine, formatLine } from '../irc/protocol';
import { createChanServ } from './chanserv';
import type { HeistEvents, ResumeLink } from './events';
import type { MissionGoal } from './mission';

const flushMicro = () => new Promise<void>(r => setTimeout(r, 0));
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

const makeCtx = (bus: ReturnType<typeof createBus<HeistEvents>>, signal: AbortSignal) => ({
  argv: [] as string[],
  write: () => {}, print: () => {}, printError: () => {},
  prompt: () => Promise.reject(new Error('no stdin')),
  sleep: (ms: number) => new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
  }),
  signal,
  tree: {},
  bus,
  setPrompt: () => {}, setEcho: () => {}, setCompleter: () => {},
  onInterrupt: () => {}, setTitle: () => {}, exit: () => {},
});

const bootStack = () => {
  const bus = createBus<HeistEvents>();
  const ircd = createIrcd({
    bus,
    name: 'ops.mainframe.net',
    channels: {
      '#ops': {
        topic: 'classified operation — eyes only',
        privileges: { GH0ST: '@', operative: '+' },
        hidden: ['ChanServ'],
      },
    },
  });
  const chanserv = createChanServ({ ircd });
  const ac = new AbortController();
  // ircd + chanserv share the same signal for teardown.
  ircd.run(makeCtx(bus, ac.signal)).catch(() => {});
  chanserv.run(makeCtx(bus, ac.signal)).catch(() => {});
  return { bus, ircd, abort: () => ac.abort() };
};

// Scripted operative — a thin client. Sends NICK/USER/JOIN and exposes a
// typed inbox of received IRC lines.
const spawnOperative = (bus: ReturnType<typeof createBus<HeistEvents>>) => {
  const id = `op-${Math.random().toString(36).slice(2)}`;
  const transport = createBusTransport(bus, id, 'client');
  const inbox: ReturnType<typeof parseLine>[] = [];
  transport.onLine(line => { try { inbox.push(parseLine(line)); } catch { /* ignore */ } });
  bus.send('irc:connect', { id });
  transport.send('NICK operative');
  transport.send('USER operative 0 * :operative');
  transport.send('JOIN #ops');
  const say = (text: string) =>
    transport.send(formatLine({ command: 'PRIVMSG', params: ['#ops', text] }));
  return { id, transport, inbox, say };
};

// Scripted GH0ST — connects, joins, hands off a mission-complete payload, QUITs.
const spawnGh0st = (bus: ReturnType<typeof createBus<HeistEvents>>) => {
  const id = `gh-${Math.random().toString(36).slice(2)}`;
  const transport = createBusTransport(bus, id, 'client');
  bus.send('irc:connect', { id });
  transport.send('NICK GH0ST');
  transport.send('USER GH0ST 0 * :GH0ST');
  transport.send('JOIN #ops');
  return {
    id, transport,
    missionComplete(payload: { links: ResumeLink[]; goals: MissionGoal[] }) {
      bus.send('heist:mission-complete', payload);
    },
    quit() {
      transport.send(formatLine({ command: 'QUIT', params: ['clean exit'] }));
    },
  };
};

describe('ChanServ', () => {
  it('runs the end sequence after GH0ST quits: -sn mode, archived notice, menu, replies', async () => {
    const { bus, abort } = bootStack();
    const openLinks: string[] = [];
    const restarts = { count: 0 };
    bus.on('heist:open-link', p => { if (p) openLinks.push(p.url); });
    bus.on('heist:restart', () => { restarts.count++; });

    const op = spawnOperative(bus);
    const gh = spawnGh0st(bus);
    await flushMicro();

    const links: ResumeLink[] = [
      { label: 'GitHub', url: 'https://example.com/gh' },
      { label: 'LinkedIn', url: 'https://example.com/li' },
    ];
    const goals: MissionGoal[] = [
      { label: 'ls', done: true, visible: true },
      { label: 'cat', done: true, visible: true },
      { label: 'transfer', done: true, visible: true },
    ];
    gh.missionComplete({ links, goals });
    gh.quit();

    // Walk forward enough virtual wallclock for ChanServ's schedule chain to fire:
    // 400 (-sn) + 300 (archived) + 400 (checklist) + 500 (menu) = 1600ms total.
    await wait(2000);

    // -sn MODE arrived.
    const modeOff = op.inbox.find(m => m.command === 'MODE' && m.params[1] === '-sn');
    expect(modeOff?.prefix?.nick).toBe('ChanServ');

    // Server NOTICE menu arrived.
    const menu = op.inbox.find(m =>
      m.command === 'NOTICE' &&
      (m.params[1] ?? '').startsWith('tap links above, or reply with a number')
    );
    expect(menu?.prefix?.nick).toBe('ops.mainframe.net');

    // Operative sends `1` → heist:open-link with the first URL.
    op.say('1');
    await wait(300);
    expect(openLinks).toEqual(['https://example.com/gh']);

    // `links.length + 1` restarts.
    op.say(String(links.length + 1));
    await wait(1000);
    expect(restarts.count).toBe(1);

    abort();
  });
});
