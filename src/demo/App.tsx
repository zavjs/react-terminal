import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Terminal, { createBus } from '../terminal';
import type { TerminalProfile, TerminalHandle, TerminalLayout } from '../terminal';
import { profiles, defaultProfileKey } from './profiles';
import { storage } from './storage';
import { heistTree } from './heist/tree';
import { fetchPosts, populateBlogContents } from './heist/blog';
import { transfer } from './heist/transfer';
import { createGh0st } from './heist/gh0st';
import { createChanServ } from './heist/chanserv';
import { createIrcd } from './irc/ircd';
import { ircClient } from './irc/client';
import type { HeistEvents } from './heist/events';
import { Desktop } from './desktop/Desktop/Desktop';
import { buildWindowMenu } from './desktop/data/windowMenu';
import { startWatch, type WatchHandle } from './heist/watch';

const COMMS_TITLE = 'irc #ops';
const SHELL_TITLE = 'operative@mainframe';

const getKey = (profile: TerminalProfile): string =>
  Object.keys(profiles).find(k => profiles[k].name === profile.name) ?? defaultProfileKey;

const getInitialKey = (): string => {
  const urlKey = new URLSearchParams(window.location.search).get('profile');
  if (urlKey && profiles[urlKey]) return urlKey;
  return storage.getActiveProfileKey() ?? defaultProfileKey;
};

const buildProfiles = (): TerminalProfile[] => {
  const saved = storage.getSavedProfiles();
  return Object.entries(profiles).map(([key, p]) => saved[key] ?? p);
};

const setKeyInUrl = (key: string) => {
  const url = new URL(window.location.href);
  url.searchParams.set('profile', key);
  window.history.replaceState(null, '', url.toString());
};

const App = () => {
  const [allProfiles, setAllProfiles] = useState<TerminalProfile[]>(buildProfiles);
  const [profile, setProfile] = useState<TerminalProfile>(() => {
    const key = getInitialKey();
    return allProfiles.find(p => getKey(p) === key) ?? allProfiles[0];
  });

  // `terminalKey` is bumped on `heist:restart` to force a fresh Terminal
  // instance — cheaper and safer than window.location.reload().
  const [terminalKey, setTerminalKey] = useState(0);

  const terminalRef = useRef<TerminalHandle>(null);
  const [layout, setLayout] = useState<TerminalLayout | null>(null);
  // Getter is read at onSelect time, not at render, so the ref is always current.
  const getHandle = useCallback(() => terminalRef.current, []);
  const windowMenu = useMemo(
    () => buildWindowMenu(layout, getHandle),
    [layout, getHandle],
  );

  // One replay at a time. Firing again cancels the in-flight one, then
  // starts fresh — matches the "scrub to start" feel of a video player.
  // Bus-level cleanup (restart, unmount) happens in the bus effect below,
  // where the subscription is wired alongside the other heist listeners.
  const watchRef = useRef<WatchHandle | null>(null);
  useEffect(() => () => watchRef.current?.cancel(), []);
  const watch = useCallback(() => {
    const handle = terminalRef.current;
    if (!handle) return;
    watchRef.current?.cancel();
    watchRef.current = startWatch(handle);
  }, []);

  // Fire-and-forget: a failing or slow fetch can't block the demo render.
  // `~/blog/`'s contents object is shared by reference with the heist tree,
  // so populating it here surfaces the posts to the next `ls` / `cat`.
  useEffect(() => {
    let alive = true;
    fetchPosts().then((list) => {
      if (alive && list.length) populateBlogContents(list);
    });
    return () => { alive = false; };
  }, [terminalKey]);

  // One bus + ircd + services per Terminal instance. All rebuilt on restart.
  const { bus, services, comms } = useMemo(() => {
    const b = createBus<HeistEvents>();
    const ircd = createIrcd({
      bus: b,
      name: 'ops.mainframe.net',
      channels: {
        '#ops': {
          topic: 'classified operation – eyes only',
          privileges: { GH0ST: '@', operative: '+' },
          hidden: ['ChanServ'],
        },
      },
    });
    const chanserv = createChanServ({ ircd });
    const gh0st = createGh0st({ ircd });
    const commsProgram = ircClient({
      nick: 'operative',
      channel: '#ops',
      server: 'ops.mainframe.net',
      host: 'mainframe',
      title: COMMS_TITLE,
      interruptMessage: 'cannot disconnect during active operation',
      trapQuit: true,
      nickColors: { GH0ST: '38;2;0;255;65', operative: '33' },
    });
    return { bus: b, services: [ircd, chanserv, gh0st], comms: commsProgram };
  }, [terminalKey]);

  // Browser-side effects live here, not inside services.
  useEffect(() => {
    const offOpen = bus.on('heist:open-link', (payload) => {
      if (payload) window.open(payload.url, '_blank', 'noopener,noreferrer');
    });
    const offRestart = bus.on('heist:restart', () => {
      watchRef.current?.cancel();
      watchRef.current = null;
      setTerminalKey(k => k + 1);
    });
    return () => { offOpen(); offRestart(); };
  }, [bus]);

  const handleProfileChange = (p: TerminalProfile) => {
    const key = getKey(p);
    const updatedAll = allProfiles.map(existing => existing.name === p.name ? p : existing);
    const savedProfiles = Object.fromEntries(
      updatedAll.map(pr => [getKey(pr), pr])
    );
    storage.save(key, savedProfiles);
    setKeyInUrl(key);
    setAllProfiles(updatedAll);
    setProfile(p);
  };

  return (
    <Desktop bus={bus} windowMenu={windowMenu} watch={watch}>
      <Terminal
        key={terminalKey}
        ref={terminalRef}
        onLayoutChange={setLayout}
        username="operative"
        machineName="mainframe"
        profiles={allProfiles}
        profile={profile}
        onProfileChange={handleProfileChange}
        initialTree={heistTree}
        commands={[transfer]}
        services={services}
        bus={bus}
        chrome="mac-classic"
        tabs={[
          { label: COMMS_TITLE, key: 'comms', program: comms },
          { label: SHELL_TITLE, key: 'shell' },
        ]}
        initialLayout={{ direction: 'row', panes: ['comms', 'shell'], ratio: 0.5 }}
      />
    </Desktop>
  );
};

export default App;
