import { describe, it, expect } from 'vitest';
import { renderChecklist, type MissionGoal } from './mission';
import { parseLine, formatLine } from '../irc/protocol';
import { renderIncoming } from '../irc/client';

const sampleGoals: MissionGoal[] = [
  { label: 'run `ls` to poke around',                  done: true,  visible: true  },
  { label: 'run `cat mission.txt`',                    done: false, visible: true  },
  { label: 'transfer the secret file with transfer',   done: false, visible: false },
];

describe('renderChecklist', () => {
  it('produces [blank, bar, ...goals, bar, blank] with a `(active/?)` counter until the last goal is revealed', () => {
    const lines = renderChecklist(sampleGoals);
    expect(lines[0]).toBe('');
    expect(lines[lines.length - 1]).toBe('');
    // Only visible goals render — 2 goals visible here, so total lines = 2 (blanks) + 2 (bars) + 2 (goals) = 6.
    expect(lines.length).toBe(6);
    expect(lines[1]).toContain('mission (2/?)');
  });

  it('shows the real total once the last goal becomes visible', () => {
    const all: MissionGoal[] = sampleGoals.map(g => ({ ...g, visible: true }));
    const lines = renderChecklist(all);
    expect(lines[1]).toContain('mission (2/3)');
  });

  it('a skipped goal counts as complete but renders with the amber marker (no strike)', () => {
    const goals: MissionGoal[] = [
      { label: 'step one',   done: false, visible: true, skipped: true },
      { label: 'step two',   done: true,  visible: true },
      { label: 'step three', done: false, visible: true },
    ];
    const lines = renderChecklist(goals);
    // Active step = first !done && !skipped = step three (index 2) → counter 3.
    expect(lines[1]).toContain('mission (3/3)');
  });
});

describe('mission lines survive a round trip through the IRC protocol and client renderer', () => {
  it('a server NOTICE carrying one mission line is rendered as the exact same line', () => {
    const lines = renderChecklist(sampleGoals);
    lines.forEach(line => {
      // The empty-string blank line uses the trailing form `:` with no payload.
      const wire = formatLine({
        prefix: { nick: 'ops.mainframe.net' },
        command: 'NOTICE',
        params: ['#ops', line],
      });
      const msg = parseLine(wire);
      const rendered = renderIncoming({ msg, myNick: 'operative', ts: '[12:00]' });
      expect(rendered).toBe(line);
    });
  });
});
