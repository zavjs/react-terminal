import { useEffect, useState } from 'react';

/** Pure. 12-hour clock with no leading zero: `6:52 PM`, `12:05 AM`, `12:00 PM`. */
export const formatClock = (d: Date): string => {
  const h24 = d.getHours();
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const minute = String(d.getMinutes()).padStart(2, '0');
  const suffix = h24 < 12 ? 'AM' : 'PM';
  return `${h12}:${minute} ${suffix}`;
};

const msUntilNextMinute = (now: Date): number =>
  (60 - now.getSeconds()) * 1000 - now.getMilliseconds();

type Props = { className?: string };

export const Clock = ({ className }: Props) => {
  const [now, setNow] = useState(() => new Date());

  // Align to minute boundaries so the clock never drifts a few seconds behind.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const d = new Date();
      setNow(d);
      timer = setTimeout(tick, msUntilNextMinute(d));
    };
    timer = setTimeout(tick, msUntilNextMinute(new Date()));
    return () => clearTimeout(timer);
  }, []);

  return <span className={className}>{formatClock(now)}</span>;
};
