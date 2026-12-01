import type { Program } from '../../terminal';
import type { MissionGoal } from './comms';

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

// Pre-scan resume content for key: value lines whose value is a URL or
// email. Returns the links in document order so we can number them (1),
// (2), (3) and let the player open them by replying with the number.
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

// Style the streamed resume.md lines so the payload reads like a formatted
// document instead of a wall of white text. Pattern-matches markdown. URL
// and email values render in blue and get a trailing `(N)` tag matching
// their index in `links`, so the player can open them by number.
const styleResumeLine = (line: string, links: ResumeLink[]): string => {
  if (line.startsWith('# ')) {
    // Document title: blue background + bright white bold, padded for a
    // banner effect.
    return `\x1b[1m\x1b[44m\x1b[97m  ${line.slice(2)}  \x1b[0m`;
  }
  if (line.startsWith('## ')) {
    // Subheading: bold cyan.
    return `\x1b[1m\x1b[36m${line}\x1b[0m`;
  }
  if (line.trim() === '---') {
    // Horizontal rule: dim gray.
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

export const gh0st: Program = {
  name: 'GH0ST',
  async run(ctx) {
    const send = (text: string) =>
      ctx.bus.send('irc:message', { from: 'GH0ST', text });
    // Document / file-content lines. Rendered as `<GH0ST> receives:` in
    // COMMS, so streamed payloads read as inbound data, not chat.
    const sendDoc = (text: string) =>
      ctx.bus.send('irc:message', { from: 'GH0ST', text, mode: 'receives' });

    // Mission goals shown as a checklist under GH0ST chat. Each goal only
    // becomes visible after the previous one is completed; completion
    // strikes it through.
    const goals: MissionGoal[] = [
      { label: 'run `ls` to poke around',                               done: false, visible: true  },
      { label: 'run `cat mission.txt`',                                 done: false, visible: false },
      { label: 'transfer the secret file with \x1b[35mtransfer\x1b[0m', done: false, visible: false },
    ];
    const emitChecklist = () => ctx.bus.send('mission:checklist', { goals });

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

    ctx.bus.on('shell:command', (payload) => {
      const { command, argv, cwd, ok } =
        payload as { command: string; argv: string[]; cwd: string; ok: boolean };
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
        emitChecklist();
        setTimeout(() => {
          send('good. now dig deeper.');
          setTimeout(() => send('any .txt files? \x1b[33mcat\x1b[0m <file> if you find one'), 800);
        }, 400);
        return;
      }

      if (command === 'cat' && target.endsWith('mission.txt') && !goals[1].done) {
        // Player may have jumped here without ls. Flag step 1 as skipped
        // so it still renders, and force step 2 visible (otherwise the
        // just-completed step gets filtered out by the visibility gate).
        if (!goals[0].done) goals[0].skipped = true;
        goals[1].done = true;
        goals[1].skipped = false;
        goals[1].visible = true;
        goals[2].visible = true;
        emitChecklist();
      }

      if (command === 'cd' && !catSeen) {
        setTimeout(() => send('keep going.'), 300);
        return;
      }

      if (command === 'grep' && !grepSeen) {
        grepSeen = true;
        setTimeout(() => send('sharp. i like how you think.'), 400);
        return;
      }

      if (command === 'cat') {
        if (args.includes('resume')) {
          resumeSeen = true;
          setTimeout(() => {
            send("that's it. that's the payload.");
            setTimeout(() => send('send it now.  \x1b[35mtransfer resume.md GH0ST\x1b[0m'), 800);
          }, 500);
          return;
        }
        if (!catSeen) {
          catSeen = true;
          setTimeout(() => send('read everything. the answer is there.'), 400);
        }
        return;
      }
    });

    ctx.bus.on('irc:operative:message', (payload) => {
      const { text } = payload as { text: string };
      const trimmed = text.trim();
      lastActivity = Date.now();
      idleCount = 0;

      // Post-mission: digit input opens the Nth resume link in a new tab;
      // the number right after the links restarts the demo. Acks route
      // through `comms:system` so they read as ops/mainframe output —
      // GH0ST has already quit.
      if (done && resumeLinks.length > 0 && /^[1-9]\d*$/.test(trimmed)) {
        const n = Number(trimmed);
        const sysPrint = (t: string) => ctx.bus.send('comms:system', { text: t });
        if (n >= 1 && n <= resumeLinks.length) {
          const chosen = resumeLinks[n - 1];
          window.open(chosen.url, '_blank', 'noopener,noreferrer');
          setTimeout(() => sysPrint(`opening ${chosen.label}...`), 150);
          return;
        }
        if (n === resumeLinks.length + 1) {
          setTimeout(() => sysPrint('restarting operation...'), 150);
          setTimeout(() => window.location.reload(), 700);
          return;
        }
      }

      if (done) return;

      // Typing shell commands in IRC: GH0ST isn't a REPL. Snark and move on.
      const firstToken = trimmed.split(/\s+/)[0]?.toLowerCase();
      if (firstToken && SHELL_COMMANDS.has(firstToken)) {
        const pick = SHELL_SNARK[Math.floor(Math.random() * SHELL_SNARK.length)];
        setTimeout(() => send(pick), 300);
        return;
      }

      const lower = text.toLowerCase();
      if (lower.includes('hello') || lower.includes('hi') || lower.includes('hey')) {
        setTimeout(() => send('no time for pleasantries. get to work.'), 300);
      } else if (lower.includes('help')) {
        setTimeout(() => send('go to the \x1b[36mshell\x1b[0m tab. get instructions with \x1b[33mcat mission.txt\x1b[0m.'), 300);
      } else if (lower.includes('done') || lower.includes('finish')) {
        if (!resumeSeen) {
          setTimeout(() => send("you're not done. find the profile first."), 300);
        }
      }
    });

    ctx.bus.on('irc:transfer:complete', (payload) => {
      if (done) return;
      const { filename, content } = payload as { filename: string; content: string };

      // Any filename ending in `resume.md` is accepted (covers `resume.md`,
      // `./resume.md`, `~/resume.md`, `/resume.md`). Anything else is
      // acknowledged through the same "parsing" beat then rejected — the
      // player keeps control and can retry.
      if (!filename.endsWith('resume.md')) {
        ctx.bus.send('irc:transfer:reject', { filename });
        send('received. parsing...');
        setTimeout(() => {
          send('\x1b[2m\x1b[90m...no match on target signature.\x1b[0m');
          setTimeout(() => {
            send(`\x1b[31mwrong file.\x1b[0m find the right one. try again.`);
          }, 600);
        }, 1200);
        return;
      }

      ctx.bus.send('irc:transfer:ack', { filename });
      done = true;
      resumeLinks = buildResumeLinks(content);
      send('received. parsing...');
      setTimeout(() => {
        sendDoc('---');
        const lines = content.split('\n');
        lines.forEach((line, i) => {
          setTimeout(() => sendDoc(line ? styleResumeLine(line, resumeLinks) : ' '), i * 80);
        });
        const finalDelay = lines.length * 80 + 200;
        setTimeout(() => {
          sendDoc('---');
          // Stream closed — now tick off the final goal below the dump.
          // Any earlier step the player bypassed gets the "skipped" marker,
          // and all three are revealed so the final tally is complete.
          goals.forEach((g, i) => {
            if (i < 2 && !g.done) g.skipped = true;
            g.visible = true;
          });
          goals[2].done = true;
          emitChecklist();
          setTimeout(() => {
            send('\x1b[32mmission accomplished. good work, operative.\x1b[0m');
            setTimeout(() => send('burning this channel. stay sharp.'), 1200);
            setTimeout(() => {
              ctx.bus.send('irc:quit', { from: 'GH0ST', reason: 'clean exit' });
            }, 2400);

            // The menu comes from ops/mainframe, not GH0ST — show it just
            // after the quit sequence settles.
            if (resumeLinks.length > 0) {
              const openEntries = resumeLinks
                .map((l, i) => `\x1b[94m${i + 1}\x1b[0m ${l.label.toLowerCase()}`)
                .join(', ');
              const restartEntry = `\x1b[94m${resumeLinks.length + 1}\x1b[0m restart game`;
              setTimeout(() => {
                ctx.bus.send('comms:system', {
                  text: `reply with a number to open — ${openEntries}. ${restartEntry}.`,
                });
              }, 3200);
            }
          }, 400);
        }, finalDelay);
      }, 1200);
    });

    // Opening sequence
    await ctx.sleep(1200);
    send("you're in. finally.");
    await ctx.sleep(1200);
    send("target's profile is on this machine. find it, send it to me via the \x1b[35mtransfer\x1b[0m command.");
    await ctx.sleep(900);
    send('\x1b[36mshell\x1b[0m tab is right there — next to this one. start with \x1b[33mls\x1b[0m.');
    await ctx.sleep(600);
    emitChecklist();

    // Idle nudge loop
    while (!ctx.signal.aborted && !done) {
      await ctx.sleep(25000);
      if (done) break;
      if (Date.now() - lastActivity > 22000) {
        send(IDLE_NUDGES[Math.min(idleCount, IDLE_NUDGES.length - 1)]);
        idleCount++;
      }
    }
  },
};
