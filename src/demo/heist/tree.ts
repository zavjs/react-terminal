import type { Tree } from '../../terminal';

export const heistTree: Tree = {
  README: {
    type: 'file',
    content: `OPERATIVE.

Your mission: locate the target's profile and transmit it.

Start here:
  cat mission.txt

Skip the game:
  cat resume.md`,
  },
  'mission.txt': {
    type: 'file',
    content: `\x1b[1m\x1b[44m\x1b[97m  BRIEFING — EYES ONLY  \x1b[0m
\x1b[2m\x1b[90m=====================\x1b[0m

\x1b[1m\x1b[33mTarget:\x1b[0m    a dossier of the subject's career.
\x1b[1m\x1b[33mFormat:\x1b[0m    markdown, hand-maintained.
\x1b[1m\x1b[33mObjective:\x1b[0m locate the file, then  \x1b[35mtransfer <file> GH0ST\x1b[0m

\x1b[1m\x1b[33mHint:\x1b[0m
  My first starts the subject line when you reply to an email
  My second's what you get when you add up a tally,
  My third you'll find twice in "elite."

\x1b[2m\x1b[90m─── GH0ST is waiting on COMMS. Move. ───\x1b[0m`,
  },
  intel: {
    type: 'dir',
    contents: {
      'target.md': {
        type: 'file',
        content: `TARGET PROFILE
==============

Asset type:  professional resume
Format:      markdown
Filename:    resume.md
Location:    ~/

Once located, transmit immediately:
  \x1b[35mtransfer resume.md GH0ST\x1b[0m`,
      },
      'intercept.log': {
        type: 'file',
        content: `[2026-11-01 03:12] signal intercepted — partial decode follows
[2026-11-01 03:12] ...typescript react node...
[2026-11-01 03:12] ...senior engineer...
[2026-11-01 03:13] ...github.com/zavjs...
[2026-11-01 03:13] transmission cut — full payload at ~/resume.md`,
      },
    },
  },
  'resume.md': {
    type: 'file',
    content: `# Henri Zavareze
## Software Engineer

Full-stack engineer with a focus on developer experience,
type systems, and clean architecture.

---

Skills:    TypeScript · React · Node.js · Go
Interests: compilers, terminal UIs, distributed systems

GitHub:    github.com/zavjs
LinkedIn:  linkedin.com/in/henrizav/
Email:     henri.zavareze@gmail.com

---

Available for senior / staff engineering roles.
`,
  },
};
