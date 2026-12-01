import { useEffect, useMemo, useState } from 'react';
import Terminal, { createBus } from '../terminal';
import type { TerminalProfile } from '../terminal';
import { profiles, defaultProfileKey } from './profiles';
import { storage } from './storage';
import { heistTree } from './heist/tree';
import { transfer } from './heist/transfer';
import { createGh0st } from './heist/gh0st';
import { createChanServ } from './heist/chanserv';
import { createIrcd } from './irc/ircd';
import { ircClient } from './irc/client';
import type { HeistEvents } from './heist/events';

const COMMS_TITLE = 'irc #ops';
const SHELL_TITLE = 'operative@mainframe';
const MOBILE_FONT_SIZE = 15;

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

const useNarrowViewport = (): boolean => {
  const [narrow, setNarrow] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 700px)');
    const onChange = (e: MediaQueryListEvent) => setNarrow(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return narrow;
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
    const offRestart = bus.on('heist:restart', () => setTerminalKey(k => k + 1));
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

  const narrow = useNarrowViewport();
  const activeProfile = narrow
    ? { ...profile, text: { ...profile.text, font: { ...profile.text.font, size: MOBILE_FONT_SIZE } } }
    : profile;

  return (
    <div className="app">
      <Terminal
        key={terminalKey}
        username="operative"
        machineName="mainframe"
        profiles={allProfiles}
        profile={activeProfile}
        onProfileChange={handleProfileChange}
        initialTree={heistTree}
        commands={[transfer]}
        services={services}
        bus={bus}
        tabs={[
          { label: COMMS_TITLE, key: 'comms', program: comms },
          { label: SHELL_TITLE, key: 'shell' },
        ]}
        initialLayout={{ direction: 'row', panes: ['comms', 'shell'], ratio: 0.5 }}
      />
      <footer className="credits">
        <a href="https://github.com/zavjs/react-terminal" target="_blank" rel="noopener noreferrer">GitHub</a>
      </footer>
    </div>
  );
};

export default App;
