import { nanoid } from 'nanoid';
import type { Bus, Program } from '../../terminal';
import { createBusTransport } from '../irc/transport';
import { formatLine, parseLine as parseLineLocal } from '../irc/protocol';
import { renderChecklist, type MissionGoal } from './mission';
import type { HeistEvents } from './events';
import type { Ircd } from '../irc/ircd';

// Known shell commands. When a player types one of these in IRC, GH0ST
// snarks instead of silently ignoring — makes it clear the shell lives
// in the other tab.
const SHELL_COMMANDS = new Set([
  'ls', 'cd', 'cat', 'pwd', 'clear', 'echo', 'history',
  'cp', 'mv', 'rm', 'mkdir', 'touch', 'grep', 'transfer',
]);

const SHELL_SNARK: string[] = [
  "this isn't a shell. type commands in the \x1b[36mshell\x1b[0m tab.",
  "wrong window. shell's one tab over.",
  "i don't execute commands. the shell does.",
  "amateur. use the \x1b[36mshell\x1b[0m tab.",
  "nice try. i only read ops chatter.",
  "that's for the shell, not me.",
];

type ResumeLink = { label: string; url: string };

const URL_WITH_TLD = /^[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/;
const EMAIL = /^[\w.+-]+@[\w-]+\.[\w.-]+$/;

const buildResumeLinks = (content: string): ResumeLink[] => {
  const links: ResumeLink[] = [];
  content.split('\n').forEach(line => {
    const kv = line.match(/^([\w ]+):(\s+)(.+)$/);
    if (!kv) return;
    const label = kv[1].trim();
    const value = kv[3].trim();
    if (/^https?:\/\//i.test(value)) links.push({ label, url: value });
    else if (EMAIL.test(value)) links.push({ label, url: `mailto:${value}` });
    else if (URL_WITH_TLD.test(value)) links.push({ label, url: `https://${value}` });
  });
  return links;
};

const styleResumeLine = (line: string, links: ResumeLink[]): string => {
  if (line.startsWith('# ')) {
    return `\x1b[1m\x1b[44m\x1b[97m  ${line.slice(2)}  \x1b[0m`;
  }
  if (line.startsWith('## ')) {
    return `\x1b[1m\x1b[36m${line}\x1b[0m`;
  }
  if (line.trim() === '---') {
    return `\x1b[2m\x1b[90m${line}\x1b[0m`;
  }
  const kv = line.match(/^([\w ]+):(\s+)(.+)$/);
  if (kv) {
    const [, key, spaces, value] = kv;
    const trimmed = value.trim();
    const labelKey = key.trim();
    const linkIdx = links.findIndex(l => l.label === labelKey);
    const isLinkable =
      /^https?:\/\//i.test(trimmed) || EMAIL.test(trimmed) || URL_WITH_TLD.test(trimmed);
    const styledValue = isLinkable && linkIdx >= 0
      ? `\x1b[94m${value}\x1b[0m \x1b[2m(${linkIdx + 1})\x1b[0m`
      : value;
    return `\x1b[1m\x1b[33m${key}:\x1b[0m${spaces}${styledValue}`;
  }
  return line;
};

export type Gh0stOptions = {
  ircd: Ircd;
  /** Channel GH0ST joins and operates on, including the leading `#`. */
  channel?: string;
};

export const createGh0st = ({ ircd, channel = '#ops' }: Gh0stOptions): Program => ({
  name: 'GH0ST',
  async run(ctx) {
    const bus = ctx.bus as Bus<HeistEvents>;

    // --- IRC wiring --------------------------------------------------------
    const id = nanoid();
    const transport = createBusTransport(ctx.bus, id, 'client');
    bus.send('irc:connect', { id });
    transport.send(formatLine({ command: 'NICK', params: ['GH0ST'] }));
    transport.send(formatLine({ command: 'USER', params: ['GH0ST', '0', '*', 'GH0ST'] }));
    transport.send(formatLine({ command: 'JOIN', params: [channel] }));

    const say = (text: string) =>
      transport.send(formatLine({ command: 'PRIVMSG', params: [channel, text] }));
    const sendDoc = (text: string) =>
      transport.send(formatLine({ command: 'NOTICE', params: [channel, text] }));
    const srvNotice = (text: string) => ircd.serverNotice(channel, text);

    // --- Story helpers -----------------------------------------------------
    // Fire-and-forget async schedule. ctx.sleep throws on abort — swallow so
    // service teardown doesn't show up as an unhandled rejection.
    const schedule = (fn: () => Promise<void>) => { fn().catch(() => {}); };

    const emitChecklist = (goals: readonly MissionGoal[]) =>
      renderChecklist(goals).forEach(line => srvNotice(line));

    // --- Mission state -----------------------------------------------------
    const goals: MissionGoal[] = [
      { label: 'run `ls` to poke around',                               done: false, visible: true  },
      { label: 'run `cat mission.txt`',                                 done: false, visible: false },
      { label: 'transfer the secret file with \x1b[35mtransfer\x1b[0m', done: false, visible: false },
    ];

    let lsSeen = false;
    let catSeen = false;
    let resumeSeen = false;
    let grepSeen = false;
    let done = false;
    let lastActivity = Date.now();
    let idleCount = 0;
    let resumeLinks: ResumeLink[] = [];

    const IDLE_NUDGES = [
      'you still there?',
      'tick. tock.',
      "i don't have all night.",
      'move.',
    ];

    const GREET_RE = /\b(hi|hey|hello)\b/i;
    const HELP_RE = /\bhelp\b/i;
    const DONE_RE = /\b(done|finish(?:ed)?)\b/i;

    // --- Bus handlers ------------------------------------------------------
    bus.on('shell:command', (payload) => {
      if (!payload) return;
      const { command, argv, cwd, ok } = payload;
      if (!ok || done) return;
      lastActivity = Date.now();
      idleCount = 0;

      const args = argv.slice(1).join(' ');
      const target = argv[1] ?? '';

      if (command === 'ls' && cwd === '/' && !lsSeen) {
        lsSeen = true;
        goals[0].done = true;
        goals[0].skipped = false;
        goals[1].visible = true;
        emitChecklist(goals);
        schedule(async () => {
          await ctx.sleep(400);
          say('good. now dig deeper.');
          await ctx.sleep(800);
          say('any .txt files? \x1b[33mcat\x1b[0m <file> if you find one');
        });
        return;
      }

      if (command === 'cat' && target.endsWith('mission.txt') && !goals[1].done) {
        // Player may have jumped here without ls. Flag step 1 as skipped so
        // it still renders, and force step 2 visible (otherwise the
        // just-completed step gets filtered out by the visibility gate).
        if (!goals[0].done) goals[0].skipped = true;
        goals[1].done = true;
        goals[1].skipped = false;
        goals[1].visible = true;
        goals[2].visible = true;
        emitChecklist(goals);
      }

      if (command === 'cd' && !catSeen) {
        schedule(async () => { await ctx.sleep(300); say('keep going.'); });
        return;
      }

      if (command === 'grep' && !grepSeen) {
        grepSeen = true;
        schedule(async () => { await ctx.sleep(400); say('sharp. i like how you think.'); });
        return;
      }

      if (command === 'cat') {
        if (args.includes('resume')) {
          resumeSeen = true;
          schedule(async () => {
            await ctx.sleep(500);
            say("that's it. that's the payload.");
            await ctx.sleep(800);
            say('send it now.  \x1b[35mtransfer resume.md GH0ST\x1b[0m');
          });
          return;
        }
        if (!catSeen) {
          catSeen = true;
          schedule(async () => { await ctx.sleep(400); say('read everything. the answer is there.'); });
        }
        return;
      }
    });

    // Inbound chat from the operative: parse the raw line so we only react to
    // PRIVMSGs targeting the channel.
    transport.onLine((raw) => {
      let msg;
      try { msg = parseLineLocal(raw); } catch { return; }
      if (msg.command !== 'PRIVMSG') return;
      const from = msg.prefix?.nick;
      if (!from || from === 'GH0ST') return;
      const text = msg.params[1] ?? '';
      const trimmed = text.trim();
      lastActivity = Date.now();
      idleCount = 0;

      // Post-mission: digit input opens the Nth resume link; the number right
      // after the links restarts the demo. Acks go through the ircd as server
      // NOTICEs — GH0ST has already quit.
      if (done && resumeLinks.length > 0 && /^[1-9]\d*$/.test(trimmed)) {
        const n = Number(trimmed);
        if (n >= 1 && n <= resumeLinks.length) {
          const chosen = resumeLinks[n - 1];
          bus.send('heist:open-link', { url: chosen.url });
          schedule(async () => {
            await ctx.sleep(150);
            srvNotice(`opening ${chosen.label}...`);
          });
          return;
        }
        if (n === resumeLinks.length + 1) {
          schedule(async () => {
            await ctx.sleep(150);
            srvNotice('restarting operation...');
            await ctx.sleep(550);
            bus.send('heist:restart');
          });
          return;
        }
      }

      if (done) return;

      // Typing shell commands in IRC: GH0ST isn't a REPL. Snark and move on.
      const firstToken = trimmed.split(/\s+/)[0]?.toLowerCase();
      if (firstToken && SHELL_COMMANDS.has(firstToken)) {
        const pick = SHELL_SNARK[Math.floor(Math.random() * SHELL_SNARK.length)];
        schedule(async () => { await ctx.sleep(300); say(pick); });
        return;
      }

      if (GREET_RE.test(trimmed)) {
        schedule(async () => { await ctx.sleep(300); say('no time for pleasantries. get to work.'); });
      } else if (HELP_RE.test(trimmed)) {
        schedule(async () => {
          await ctx.sleep(300);
          say('go to the \x1b[36mshell\x1b[0m tab. get instructions with \x1b[33mcat mission.txt\x1b[0m.');
        });
      } else if (DONE_RE.test(trimmed) && !resumeSeen) {
        schedule(async () => { await ctx.sleep(300); say("you're not done. find the profile first."); });
      }
    });

    bus.on('transfer:complete', (payload) => {
      if (done || !payload) return;
      const { filename, content } = payload;

      // Any filename ending in `resume.md` is accepted. Anything else is
      // acknowledged through the same "parsing" beat then rejected — the
      // player keeps control and can retry.
      if (!filename.endsWith('resume.md')) {
        bus.send('transfer:reject', { filename });
        schedule(async () => {
          say('received. parsing...');
          await ctx.sleep(1200);
          say('\x1b[2m\x1b[90m...no match on target signature.\x1b[0m');
          await ctx.sleep(600);
          say(`\x1b[31mwrong file.\x1b[0m find the right one. try again.`);
        });
        return;
      }

      bus.send('transfer:ack', { filename });
      done = true;
      resumeLinks = buildResumeLinks(content);
      schedule(async () => {
        say('received. parsing...');
        await ctx.sleep(1200);
        sendDoc('---');
        const lines = content.split('\n');
        for (let i = 0; i < lines.length; i++) {
          sendDoc(lines[i] ? styleResumeLine(lines[i], resumeLinks) : ' ');
          await ctx.sleep(80);
        }
        await ctx.sleep(200);
        sendDoc('---');

        await ctx.sleep(400);
        say('\x1b[32mmission accomplished. good work, operative.\x1b[0m');
        await ctx.sleep(1200);
        say('burning this channel. stay sharp.');
        await ctx.sleep(1200);
        transport.send(formatLine({ command: 'QUIT', params: ['clean exit'] }));
        bus.send('irc:disconnect', { id, reason: 'clean exit' });

        // Final checklist lands after GH0ST departs — any earlier step the
        // player bypassed gets the "skipped" marker, and all three are
        // revealed so the final tally is complete.
        goals.forEach((g, i) => {
          if (i < 2 && !g.done) g.skipped = true;
          g.visible = true;
        });
        goals[2].done = true;
        await ctx.sleep(600);
        emitChecklist(goals);

        // The menu comes from ops/mainframe, not GH0ST — show it just after
        // the final checklist settles.
        if (resumeLinks.length > 0) {
          await ctx.sleep(600);
          const openEntries = resumeLinks
            .map((l, i) => `\x1b[94m${i + 1}\x1b[0m ${l.label.toLowerCase()}`)
            .join(', ');
          const restartEntry = `\x1b[94m${resumeLinks.length + 1}\x1b[0m restart game`;
          srvNotice('');
          srvNotice(`reply with a number to open — ${openEntries}. ${restartEntry}.`);
        }
      });
    });

    // --- Opening sequence + idle loop --------------------------------------
    await ctx.sleep(1200);
    say("you're in. finally.");
    await ctx.sleep(1200);
    say("target's profile is on this machine. find it, send it to me via the \x1b[35mtransfer\x1b[0m command.");
    await ctx.sleep(900);
    say('\x1b[36mshell\x1b[0m tab is right there — next to this one. start with \x1b[33mls\x1b[0m.');
    await ctx.sleep(600);
    emitChecklist(goals);

    while (!ctx.signal.aborted && !done) {
      await ctx.sleep(25000);
      if (done) break;
      if (Date.now() - lastActivity > 22000) {
        say(IDLE_NUDGES[Math.min(idleCount, IDLE_NUDGES.length - 1)]);
        idleCount++;
      }
    }
  },
});
