import type { MissionProgress } from '../../heist/mission';

type Props = { progress: MissionProgress | null; className?: string };

type Visual = { state: 'not-started' | 'in-progress' | 'complete'; label: string; aria: string };

/** Pure. Maps the progress payload to the three states in section 5.6. The
 *  initial `not-started` case covers both "no event yet" (null) and "nothing
 *  completed" (done === 0) — neither should flash an "in-progress" indicator. */
export const visualOf = (progress: MissionProgress | null): Visual => {
  if (!progress || (progress.done === 0 && !progress.complete)) {
    return { state: 'not-started', label: 'Mission', aria: 'Mission not started' };
  }
  if (progress.complete) {
    return { state: 'complete', label: 'Mission', aria: 'Mission complete' };
  }
  const total = progress.total === null ? '?' : String(progress.total);
  const aria = progress.total === null
    ? `Mission ${progress.done} of unknown`
    : `Mission ${progress.done} of ${progress.total}`;
  return { state: 'in-progress', label: `Mission ${progress.done}/${total}`, aria };
};

const Dot = ({ state }: { state: Visual['state'] }) => {
  // Draw: hollow black ring (not-started), half-filled black (in-progress),
  // solid green (complete). Shared geometry — only fills change.
  if (state === 'complete') {
    return (
      <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden>
        <circle cx={6} cy={6} r={4.5} fill="#2FAE3A" stroke="#1E7A27" strokeWidth={1.5} />
      </svg>
    );
  }
  if (state === 'in-progress') {
    return (
      <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden>
        <circle cx={6} cy={6} r={4.5} fill="none" stroke="#000" strokeWidth={1.5} />
        <path d="M6 1.5 A4.5 4.5 0 0 0 6 10.5 Z" fill="#000" />
      </svg>
    );
  }
  // Not-started: gray hollow ring. Black would read as unread/urgent and red
  // would read as error; etched-separator gray matches "quiet / pending".
  return (
    <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden>
      <circle cx={6} cy={6} r={4.5} fill="none" stroke="#9A9A9A" strokeWidth={1.5} />
    </svg>
  );
};

export const MissionStatus = ({ progress, className }: Props) => {
  const v = visualOf(progress);
  return (
    <span role="img" aria-label={v.aria} title={v.aria} className={className}>
      <Dot state={v.state} />
      <span>{v.label}</span>
    </span>
  );
};
