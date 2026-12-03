import type { ShellCommandEvent } from '../../terminal';
import type { IrcEvents } from '../irc/events';
import type { MissionGoal, MissionProgress } from './mission';

export type ResumeLink = { label: string; url: string };

/** Event map for the demo. Passed to `createBus<HeistEvents>()` so every
 *  `bus.send` / `bus.on` payload is checked by the compiler. */
export type HeistEvents = IrcEvents & {
  // Shell → listeners. Emitted by the terminal for every command.
  'shell:command': ShellCommandEvent;

  // transfer command handshake (demo-side).
  'transfer:complete': { filename: string; content: string };
  'transfer:ack': { filename: string };
  'transfer:reject': { filename: string };

  // Mission progress snapshot, emitted alongside each checklist render.
  'mission:progress': MissionProgress;

  // GH0ST hands the post-mission payload to ChanServ once the resume is
  // accepted — ChanServ owns the closing beats (checklist + number menu).
  'heist:mission-complete': { links: ResumeLink[]; goals: MissionGoal[] };

  // Browser side effects routed through the host (App), never called from a service.
  'heist:open-link': { url: string };
  'heist:restart': undefined;
};
