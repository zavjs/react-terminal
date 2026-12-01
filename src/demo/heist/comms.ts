import type { Program } from '../../terminal';

export type MissionGoal = {
  label: string;
  done: boolean;
  visible: boolean;
  /** True when the player bypassed this step but reached a later one.
   * Rendered with a distinct icon so completion-by-skip is legible. */
  skipped?: boolean;
};
export type MissionChecklist = { goals: MissionGoal[] };

const timestamp = () => {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `[${hh}:${mm}]`;
};

const dim = (text: string) => `\x1b[2m\x1b[90m${text}\x1b[0m`;

const ts = () => dim(timestamp());
const SRV  = (text: string) => dim(`${timestamp()} -ops.mainframe.net- ${text}`);
const SYS  = (text: string) => dim(`${timestamp()} *** ${text}`);
const CHAN = (text: string) => dim(`${timestamp()} ${text}`);

const NICK_GH0ST = (text: string, verb: string = 'says:') =>
  `${ts()} \x1b[1m\x1b[38;2;0;255;65m<GH0ST>\x1b[0m ${dim(verb)} ${text}`;
const NICK_OPS  = (text: string) =>
  `${ts()} \x1b[1m\x1b[33m<operative>\x1b[0m ${text}`;

export const comms: Program = {
  name: 'comms',
  async run(ctx) {
    ctx.setTitle('COMMS [#ops]');
    ctx.setPrompt(`[\x1b[32m#ops\x1b[0m] \x1b[33moperative\x1b[0m\x1b[1m>\x1b[0m `);
    ctx.setEcho(false);

    ctx.onInterrupt(() => {
      ctx.print(`${ts()} \x1b[1m\x1b[31m!!! cannot disconnect during active operation\x1b[0m`);
    });

    ctx.bus.on('irc:message', (payload) => {
      const { text, mode } = payload as {
        from: string;
        text: string;
        mode?: 'says' | 'receives';
      };
      const verb = mode === 'receives' ? 'receives:' : 'says:';
      ctx.print(NICK_GH0ST(text, verb));
    });

    ctx.bus.on('mission:checklist', (payload) => {
      const { goals } = payload as MissionChecklist;
      // Counter = active step (1-based index of the first unfinished one,
      // clamped). Total is "?" until the final step is revealed, then the
      // full step count — so the player doesn't see the total until the
      // mission is fully scoped.
      const firstPending = goals.findIndex(g => !g.done && !g.skipped);
      const active = firstPending === -1 ? goals.length : firstPending + 1;
      const total = goals[goals.length - 1].visible ? String(goals.length) : '?';
      const bar = dim(`─── mission (${active}/${total}) ───`);
      ctx.print('');
      ctx.print(bar);
      goals.filter(g => g.visible).forEach(g => {
        // Strip inner SGR from the label so dim/strike wrappers don't get
        // reset mid-line by an embedded `\x1b[0m`.
        const plain = g.label.replace(/\x1b\[[^m]*m/g, '');
        if (g.done) {
          // Green ball + dim/strike label. Ball opts out of the wrapper
          // so it stays bright.
          ctx.print(`\x1b[2m\x1b[9m  [\x1b[0m\x1b[1m\x1b[92m●\x1b[0m\x1b[2m\x1b[9m] ${plain}\x1b[0m`);
        } else if (g.skipped) {
          // Amber square + dim label (no strike — it wasn't completed, just
          // bypassed).
          ctx.print(`\x1b[2m  [\x1b[0m\x1b[1m\x1b[93m■\x1b[0m\x1b[2m] ${plain}\x1b[0m`);
        } else {
          // Pending: red ball, full-strength label.
          ctx.print(`  [\x1b[1m\x1b[91m●\x1b[0m] ${g.label}`);
        }
      });
      ctx.print(bar);
      ctx.print('');
    });

    // Non-GH0ST system line (e.g. post-quit menu). Rendered without the
    // nick prefix so it reads as channel/ops output, not an in-character
    // message.
    ctx.bus.on('comms:system', (payload) => {
      const { text } = payload as { text: string };
      ctx.print('');
      ctx.print(text);
    });

    ctx.bus.on('irc:quit', (payload) => {
      const { from, reason } = payload as { from: string; reason: string };
      ctx.print('');
      ctx.print(SYS(`${from} has quit (${reason})`));
      ctx.print(CHAN(`-!- Mode #ops [-sn] by ChanServ`));
      ctx.print(SYS('channel archived. transmission closed.'));
    });

    // Connection sequence — all dimmed so GH0ST messages stand out.
    ctx.print(SRV('*** Looking up your hostname...'));
    await ctx.sleep(300);
    ctx.print(SRV('*** Found your hostname'));
    await ctx.sleep(200);
    ctx.print(SRV('*** Checking ident...'));
    await ctx.sleep(400);
    ctx.print(SRV('*** No ident response'));
    await ctx.sleep(150);
    ctx.print('');
    ctx.print(SYS('operative (operative@mainframe) has joined #ops'));
    ctx.print(CHAN('#ops topic: classified operation — eyes only'));
    ctx.print(CHAN('#ops users: @GH0ST +operative'));
    ctx.print(CHAN('-!- Mode #ops [+sn] by ChanServ'));
    ctx.print('');

    while (!ctx.signal.aborted) {
      const line = await ctx.prompt();
      if (!line.trim()) continue;
      ctx.print(NICK_OPS(line));
      ctx.bus.send('irc:operative:message', { text: line });
    }
  },
};
