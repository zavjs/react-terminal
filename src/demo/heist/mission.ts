export type MissionGoal = {
  label: string;
  done: boolean;
  visible: boolean;
  /** True when the player bypassed this step but reached a later one.
   *  Rendered with a distinct marker so completion-by-skip is legible. */
  skipped?: boolean;
};

const dim = (text: string) => `\x1b[2m\x1b[90m${text}\x1b[0m`;

/** Produce the checklist as a sequence of lines (blank-line padded).
 *  Each line is passed to the ircd as a single server NOTICE — the client
 *  renders them as-is, keeping the current look pixel-identical. */
export const renderChecklist = (goals: readonly MissionGoal[]): string[] => {
  // Counter = active step (1-based index of the first unfinished one, clamped).
  // Total is "?" until the final step is revealed, then the full step count —
  // so the player doesn't see the total until the mission is fully scoped.
  const firstPending = goals.findIndex(g => !g.done && !g.skipped);
  const active = firstPending === -1 ? goals.length : firstPending + 1;
  const total = goals[goals.length - 1].visible ? String(goals.length) : '?';
  const bar = dim(`─── mission (${active}/${total}) ───`);

  const out: string[] = ['', bar];
  goals.filter(g => g.visible).forEach(g => {
    // Strip inner SGR from the label so dim/strike wrappers don't get reset
    // mid-line by an embedded `\x1b[0m`.
    const plain = g.label.replace(/\x1b\[[^m]*m/g, '');
    if (g.done) {
      // Green ball + dim/strike label. Ball opts out of the wrapper so it
      // stays bright.
      out.push(`\x1b[2m\x1b[9m  [\x1b[0m\x1b[1m\x1b[92m●\x1b[0m\x1b[2m\x1b[9m] ${plain}\x1b[0m`);
    } else if (g.skipped) {
      // Amber square + dim label (no strike — it wasn't completed, just bypassed).
      out.push(`\x1b[2m  [\x1b[0m\x1b[1m\x1b[93m■\x1b[0m\x1b[2m] ${plain}\x1b[0m`);
    } else {
      // Pending: hollow gray ring, full-strength label.
      out.push(`  [\x1b[90m○\x1b[0m] ${g.label}`);
    }
  });
  out.push(bar);
  out.push('');
  return out;
};
