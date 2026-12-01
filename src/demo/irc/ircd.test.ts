import { describe, it, expect } from 'vitest';
import { createBus } from '../../terminal';
import { createIrcd, type Ircd } from './ircd';
import { createBusTransport, type IrcTransport } from './transport';
import { parseLine } from './protocol';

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

const bootIrcd = async (): Promise<{ bus: ReturnType<typeof createBus>; ircd: Ircd; abort: () => void }> => {
  const bus = createBus();
  const ircd = createIrcd({ bus, name: 'ops.mainframe.net' }) as Ircd;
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
