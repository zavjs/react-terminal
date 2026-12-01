import { useEffect, useState, type KeyboardEvent } from 'react';
import { clamp } from '../utils/clamp';

type Props = {
  value: number;
  min: number;
  max: number;
  className?: string;
  /** Called with the parsed, clamped integer once the user commits (blur /
   *  Enter). While the user is editing, the local draft string is allowed to
   *  be empty or in-flight without the outer state snapping to 0. */
  onCommit: (value: number) => void;
};

/** Number input that tolerates an empty draft while the user is editing.
 *  Commits a parsed, clamped integer on blur or Enter; reverts to the prior
 *  value if the final draft is unparseable. */
export const NumberInput = ({ value, min, max, className, onCommit }: Props) => {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => { setDraft(String(value)); }, [value]);

  const commit = () => {
    if (draft.trim() === '') { setDraft(String(value)); return; }
    const parsed = Number(draft);
    if (!Number.isFinite(parsed)) { setDraft(String(value)); return; }
    const next = clamp(Math.round(parsed), min, max);
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
      (event.target as HTMLInputElement).blur();
    }
  };

  return (
    <input
      type="number"
      className={className}
      min={min}
      max={max}
      value={draft}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={handleKeyDown}
    />
  );
};
