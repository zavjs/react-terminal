import { describe, it, expect } from 'vitest';
import { createBus } from '../../terminal';
import { createIrcd, type Ircd } from './ircd';
import { createBusTransport, type IrcTransport } from './transport';
import { parseLine } from './protocol';
import type { IrcEvents } from './events';

type Client = {
  id: string;
  transport: IrcTransport;
  inbox: ReturnType<typeof parseLine>[];
  raw: string[];
};

const makeClient = (bus: ReturnType<typeof createBus>, id: string): Client => {
  const transport = createBusTransport(bus, id, 'client');
  const inbox: ReturnType<typeof parseLine>[] = [];
  const raw: string[] = [];
  transport.onLine(line => { raw.push(line); try { inbox.push(parseLine(line)); } catch { /* ignore */ } });
  return { id, transport, inbox, raw };
};

const bootIrcd = async (opts: { channels?: Parameters<typeof createIrcd>[0]['channels'] } = {}): Promise<{ bus: ReturnType<typeof createBus<IrcEvents>>; ircd: Ircd; abort: () => void }> => {
  const bus = createBus<IrcEvents>();
  const ircd = createIrcd({ bus, name: 'ops.mainframe.net', channels: opts.channels });
  const ac = new AbortController();
  // Lightweight service ctx — we only need bus + signal for ircd.
  ircd.run({
    argv: [],
    write: () => {}, print: () => {}, printError: () => {},
    prompt: () => Promise.reject(new Error('no stdin')),
    sleep: (ms) => new Promise(r => setTimeout(r, ms)),
    signal: ac.signal,
    tree: {},
    bus,
    setPrompt: () => {}, setEcho: () => {}, setCompleter: () => {},
    onInterrupt: () => {}, setTitle: () => {}, exit: () => {},
  }).catch(() => {});
  return { bus, ircd, abort: () => ac.abort() };
};

const register = (ircd: Ircd, client: Client, nick: string) => {
  ircd.acceptConnection(client.id);
  client.transport.send(`NICK ${nick}`);
  client.transport.send(`USER ${nick} 0 * :${nick}`);
};

describe('ircd routing', () => {
  it('registration yields a 001 welcome addressed to the registering nick', async () => {
    const { bus, ircd, abort } = await bootIrcd();
    const alice = makeClient(bus, 'alice');
    register(ircd, alice, 'alice');
    const welcome = alice.inbox.find(m => m.command === '001');
    expect(welcome).toBeTruthy();
    expect(welcome?.params[0]).toBe('alice');
    expect(welcome?.prefix?.nick).toBe('ops.mainframe.net');
    abort();
  });

  it('two clients can join a channel and exchange PRIVMSG', async () => {
    const { bus, ircd, abort } = await bootIrcd();
    const alice = makeClient(bus, 'alice');
    const bob = makeClient(bus, 'bob');

    register(ircd, alice, 'alice');
    register(ircd, bob, 'bob');

    alice.transport.send('JOIN #ops');
    bob.transport.send('JOIN #ops');

    // Bob should see alice's JOIN broadcast once he's joined too — but by the
    // time he joins alice is already in. Both should see Bob's JOIN though.
    const bobJoinSeenByAlice = alice.inbox.find(m => m.command === 'JOIN' && m.params[0] === '#ops' && m.prefix?.nick === 'bob');
    expect(bobJoinSeenByAlice).toBeTruthy();

    // Alice sends a message. Bob receives it; Alice does not.
    alice.transport.send('PRIVMSG #ops :hello bob');
    const bobHeard = bob.inbox.find(m => m.command === 'PRIVMSG' && m.params[1] === 'hello bob');
    const aliceEcho = alice.inbox.find(m => m.command === 'PRIVMSG' && m.params[1] === 'hello bob');
    expect(bobHeard?.prefix?.nick).toBe('alice');
    expect(aliceEcho).toBeUndefined();

    // Bob sends NOTICE to alice. Alice receives it.
    bob.transport.send('NOTICE alice :private note');
    const aliceGotNotice = alice.inbox.find(m => m.command === 'NOTICE' && m.params[1] === 'private note');
    expect(aliceGotNotice?.prefix?.nick).toBe('bob');

    // Bob QUITs; alice sees the broadcast.
    bob.transport.send('QUIT :bye');
    const quitSeen = alice.inbox.find(m => m.command === 'QUIT' && m.prefix?.nick === 'bob');
    expect(quitSeen).toBeTruthy();

    abort();
  });

  it('joiner receives RPL_NAMREPLY (353) and RPL_ENDOFNAMES (366)', async () => {
    const { bus, ircd, abort } = await bootIrcd();
    const alice = makeClient(bus, 'alice');
    register(ircd, alice, 'alice');
    alice.transport.send('JOIN #ops');

    const names = alice.inbox.find(m => m.command === '353');
    const end = alice.inbox.find(m => m.command === '366');
    expect(names?.params[2]).toBe('#ops');
    expect(names?.params[3]).toContain('alice');
    expect(end?.params[1]).toBe('#ops');

    abort();
  });

  it('QUIT ends the connection — further PRIVMSGs from that id reach nobody', async () => {
    const { bus, ircd, abort } = await bootIrcd();
    const alice = makeClient(bus, 'alice');
    const bob = makeClient(bus, 'bob');
    register(ircd, alice, 'alice');
    register(ircd, bob, 'bob');
    alice.transport.send('JOIN #ops');
    bob.transport.send('JOIN #ops');

    bob.transport.send('QUIT :bye');
    const bobsInboxLen = bob.inbox.length;

    alice.transport.send('PRIVMSG #ops :still here?');
    expect(bob.inbox.length).toBe(bobsInboxLen);

    // And bob trying to speak now routes nowhere — alice doesn't hear it.
    const aliceLen = alice.inbox.length;
    bob.transport.send('PRIVMSG #ops :hello?');
    expect(alice.inbox.length).toBe(aliceLen);

    abort();
  });

  it('353 prefixes nicks with @/+ (privileges), hides `hidden` nicks, sorts @ then + then rest', async () => {
    const { bus, ircd, abort } = await bootIrcd({
      channels: {
        '#ops': {
          topic: 'classified operation — eyes only',
          privileges: { GH0ST: '@', operative: '+' },
          hidden: ['ChanServ'],
        },
      },
    });
    const chanserv = makeClient(bus, 'chanserv');
    const gh0st = makeClient(bus, 'gh0st');
    const operative = makeClient(bus, 'operative');
    register(ircd, chanserv, 'ChanServ');
    register(ircd, gh0st, 'GH0ST');
    register(ircd, operative, 'operative');
    chanserv.transport.send('JOIN #ops');
    gh0st.transport.send('JOIN #ops');
    operative.transport.send('JOIN #ops');

    const names = operative.inbox.find(m => m.command === '353');
    expect(names?.params[3]).toBe('@GH0ST +operative');

    const topic = operative.inbox.find(m => m.command === '332');
    expect(topic?.params[2]).toBe('classified operation — eyes only');

    abort();
  });

  it('server NOTICE broadcasts to channel members with server as prefix', async () => {
    const { bus, ircd, abort } = await bootIrcd();
    const alice = makeClient(bus, 'alice');
    register(ircd, alice, 'alice');
    alice.transport.send('JOIN #ops');

    ircd.serverNotice('#ops', 'maintenance window begins');

    const srvNotice = alice.inbox.find(m =>
      m.command === 'NOTICE' &&
      m.params[1] === 'maintenance window begins'
    );
    expect(srvNotice?.prefix?.nick).toBe('ops.mainframe.net');
    // Server prefix has no user or host.
    expect(srvNotice?.prefix?.user).toBeUndefined();
    expect(srvNotice?.prefix?.host).toBeUndefined();

    abort();
  });
});
