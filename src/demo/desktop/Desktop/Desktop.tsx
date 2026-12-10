import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { MenuBar } from '../MenuBar/MenuBar';
import { buildMenus, type Menu, AUTHOR_EMAIL } from '../data/menus';
import { DesktopIcon, MainframeHdIcon, TrashIcon } from './DesktopIcon';
import { usePosts } from '../hooks/usePosts';
import type { Bus } from '../../../terminal';
import type { HeistEvents } from '../../heist/events';
import type { MissionProgress } from '../../heist/mission';
import s from './Desktop.module.css';

type Props = {
  bus: Bus<HeistEvents>;
  /** Optional Window menu wired by the host to a TerminalHandle. */
  windowMenu?: Menu;
  /** Optional replay starter wired by the host to a TerminalHandle. */
  watch?: () => void;
  children: ReactNode;
};

export const Desktop = ({ bus, windowMenu, watch, children }: Props) => {
  const posts = usePosts();
  const [mission, setMission] = useState<MissionProgress | null>(null);

  useEffect(() => {
    const off = bus.on('mission:progress', (payload) => {
      if (payload) setMission(payload);
    });
    const offReset = bus.on('heist:restart', () => setMission(null));
    return () => { off(); offReset(); };
  }, [bus]);

  // Return the clipboard promise so the menu component can distinguish
  // success from failure. A missing clipboard API counts as failure.
  const copyEmail = useMemo(() => (): Promise<void> => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      return Promise.reject(new Error('clipboard API unavailable'));
    }
    return navigator.clipboard.writeText(AUTHOR_EMAIL);
  }, []);

  const restart = useMemo(() => () => bus.send('heist:restart'), [bus]);

  const menus = useMemo(
    () => buildMenus({ posts, copyEmail, restart, watch, windowMenu }),
    [posts, copyEmail, restart, watch, windowMenu],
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
