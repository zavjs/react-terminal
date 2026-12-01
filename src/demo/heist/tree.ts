import type { Tree } from '../../terminal';
import { RESUME_MD, renderResumeLines } from './resume';
import { blogContents } from './blog';

const RESUME_CONTENT = renderResumeLines(RESUME_MD).join('\n');

export const heistTree: Tree = {
  blog: { type: 'dir', contents: blogContents },
  README: {
    type: 'file',
    content: `\x1b[1m\x1b[44m\x1b[97m  OPERATIVE  \x1b[0m

Your mission: locate the target's profile and transmit it.

\x1b[1m\x1b[33mStart here:\x1b[0m
  \x1b[35mcat mission.txt\x1b[0m

\x1b[1m\x1b[33mSkip the game:\x1b[0m
  \x1b[35mcat resume.md\x1b[0m

\x1b[1m\x1b[33mAlso fair game:\x1b[0m
  \x1b[35mls blog/\x1b[0m   \x1b[2m\x1b[90m# live posts from zavjs.github.io\x1b[0m`,
  },
  'mission.txt': {
    type: 'file',
    content: `\x1b[1m\x1b[44m\x1b[97m  BRIEFING – EYES ONLY  \x1b[0m
\x1b[2m\x1b[90m=====================\x1b[0m

\x1b[1m\x1b[33mTarget:\x1b[0m    a dossier of the subject's career.
\x1b[1m\x1b[33mFormat:\x1b[0m    markdown, hand-maintained.
\x1b[1m\x1b[33mObjective:\x1b[0m locate the file, then  \x1b[35mtransfer <file> GH0ST\x1b[0m

\x1b[1m\x1b[33mHint:\x1b[0m
  My first starts the subject line when you reply to an email
  My second's what you get when you add up a tally,
  My third you'll find twice in "elite."

\x1b[2m\x1b[90m─── GH0ST is waiting on the irc #ops tab. Move. ───\x1b[0m`,
  },
  intel: {
    type: 'dir',
    contents: {
      'target.md': {
        type: 'file',
        content: `\x1b[1m\x1b[44m\x1b[97m  TARGET PROFILE  \x1b[0m
\x1b[2m\x1b[90m==============\x1b[0m

\x1b[1m\x1b[33mAsset type:\x1b[0m  professional resume
\x1b[1m\x1b[33mFormat:\x1b[0m      markdown
\x1b[1m\x1b[33mFilename:\x1b[0m    \x1b[36mresume.md\x1b[0m
\x1b[1m\x1b[33mLocation:\x1b[0m    \x1b[36m~/\x1b[0m

Once located, transmit immediately:
  \x1b[35mtransfer resume.md GH0ST\x1b[0m`,
      },
      'intercept.log': {
        type: 'file',
        content: `\x1b[2m\x1b[90m[2026-11-01 03:12]\x1b[0m signal intercepted \x1b[2m\x1b[90m– partial decode follows\x1b[0m
\x1b[2m\x1b[90m[2026-11-01 03:12]\x1b[0m \x1b[2m...\x1b[36mtypescript\x1b[0m\x1b[2m \x1b[36mreact\x1b[0m\x1b[2m \x1b[36mnode\x1b[0m\x1b[2m...\x1b[0m
\x1b[2m\x1b[90m[2026-11-01 03:12]\x1b[0m \x1b[2m\x1b[90m...\x1b[0m\x1b[33msenior engineer\x1b[0m\x1b[2m\x1b[90m...\x1b[0m
\x1b[2m\x1b[90m[2026-11-01 03:13]\x1b[0m \x1b[2m\x1b[90m...\x1b[0m\x1b[94mgithub.com/zavjs\x1b[0m\x1b[2m\x1b[90m...\x1b[0m
\x1b[2m\x1b[90m[2026-11-01 03:13]\x1b[0m \x1b[31mtransmission cut\x1b[0m \x1b[2m\x1b[90m– full payload at\x1b[0m \x1b[33m~/resume.md\x1b[0m`,
      },
    },
  },
  'resume.md': {
    type: 'file',
    content: RESUME_CONTENT,
  },
};
