import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { MenuBar } from './MenuBar';
import { buildMenus, type Menu } from './menus';
import { DesktopIcon, MainframeHdIcon, TrashIcon } from './DesktopIcon';
import { AUTHOR_EMAIL } from './menus';
import { usePosts } from './usePosts';
import type { Bus } from '../../terminal';
import type { HeistEvents } from '../heist/events';
import type { MissionProgress } from '../heist/mission';
import s from './Desktop.module.css';

type Props = {
  bus: Bus<HeistEvents>;
  /** Optional Window menu wired by the host to a TerminalHandle. */
  windowMenu?: Menu;
  children: ReactNode;
};

const EMAIL_FLASH_MS = 1600;

export const Desktop = ({ bus, windowMenu, children }: Props) => {
  const posts = usePosts();
  const [emailCopied, setEmailCopied] = useState(false);
  const [mission, setMission] = useState<MissionProgress | null>(null);

  useEffect(() => {
    const off = bus.on('mission:progress', (payload) => {
      if (payload) setMission(payload);
    });
    const offReset = bus.on('heist:restart', () => setMission(null));
    return () => { off(); offReset(); };
  }, [bus]);

  const copyEmail = useMemo(() => () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(AUTHOR_EMAIL)
      .then(() => {
        setEmailCopied(true);
        setTimeout(() => setEmailCopied(false), EMAIL_FLASH_MS);
      })
      .catch(() => {});
  }, []);

  const restart = useMemo(() => () => bus.send('heist:restart'), [bus]);

  const menus = useMemo(
    () => buildMenus({ posts, copyEmail, restart, emailCopied, windowMenu }),
    [posts, copyEmail, restart, emailCopied, windowMenu],
  );

  return (
    <div className={s.desktop}>
      <MenuBar menus={menus} mission={mission} />
      <div className={s.body}>
        <div className={s.terminalSlot}>{children}</div>
        <div className={s.iconsCol}>
          <DesktopIcon label="mainframe HD" className={s.icon}>
            <MainframeHdIcon />
          </DesktopIcon>
          <DesktopIcon label="Trash" className={s.icon}>
            <TrashIcon />
          </DesktopIcon>
        </div>
      </div>
    </div>
  );
};
