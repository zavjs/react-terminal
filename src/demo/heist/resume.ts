import { hyperlink } from '../../terminal';
import type { ResumeLink } from './events';

/** Plain markdown source for the resume. The streaming view, the
 *  `cat resume.md` view and the link parser all derive from this one string. */
export const RESUME_MD = `# Henri Zavareze
## Senior Full-Stack Engineer

React · Next.js · TypeScript · Node.js · Python · Django

Product engineer first, with 10+ years building and shipping
features customers use, in small squads alongside a PM and a
designer. Takes new products from blank canvas to production.
Builds with Claude Code daily, with human review before
anything ships. Remote, based in Brazil.

---

▸ SchooLinks · Senior Software Engineer
  Jul 2024 – Sep 2026
  • Built a Meeting Scheduler from scratch (React + Django)
    with Google and Microsoft calendar sync
  • Took BrainFlex, a new assessment product, from blank
    canvas to production

▸ Qualified Health · Freelance Software Engineer
  Apr 2024 – Feb 2025
  • Guardrails for OpenAI usage in a healthcare platform:
    patient data detected, never sent to the model, shown
    as "redacted". In production on real patient data
  • Feature flag service and SDKs (Nest.js, Python, Node,
    React) across a multi-tenant architecture

▸ Collective · Freelance Software Engineer
  Mar 2024 – Jul 2024
  • Migrated legacy PHP pages to Next.js, improving Core
    Web Vitals 3x (from 30 to 90)

▸ Dribbble · Freelance Software Engineer
  Oct 2023 – Feb 2024
  • Revamped the cancellation flow, reducing churn 15% in
    3 months on a platform with 12M users

▸ Persefoni · Senior Software Developer
  Jan 2022 – Sep 2023
  • React + Radix library (60+ components) used by six
    engineering teams

▸ Upwork · Senior Developer, UI Engineering
  Mar 2019 – Mar 2021
  • Component library of 80+ components used by 30+ teams,
    cutting new-feature development time by 35%

Earlier: Superconductive, Modus Create (Kaplan LMS for
50,000+ students), Techifide

---

GitHub:    github.com/zavjs
LinkedIn:  linkedin.com/in/henrizav
Email:     henri.zavareze@gmail.com
Website:   zavjs.github.io

Open to senior full-stack roles. Remote.
`;

const URL_WITH_TLD = /^[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/;
const EMAIL = /^[\w.+-]+@[\w-]+\.[\w.-]+$/;

/** Each `Key: value` line in the markdown whose value is a URL / email
 *  becomes a numbered link, in document order. */
export const resumeLinks = (md: string): ResumeLink[] => {
  const links: ResumeLink[] = [];
  md.split('\n').forEach(line => {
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

const DATE_LINE = /^  [A-Z][a-z]{2} \d{4} – [A-Z][a-z]{2} \d{4}$/;
const COMPANY_LINE = /^▸ (.+?) · (.+)$/;
const BULLET_LINE = /^  • (.*)$/;
const CONTINUATION_LINE = /^    \S/;

type StyleCtx = {
  lastNonEmpty: string;
  isEarlierContinuation: boolean;
};

/** Style one markdown line of the resume. `links` is the full link list in
 *  document order; the `(n)` tag on each link line indexes into it, matching
 *  the ChanServ menu numbers. `ctx` carries the look-behind state the
 *  renderer needs to disambiguate patterns (skills after subtitle, `Earlier:`
 *  continuation). */
const styleResumeLine = (line: string, links: ResumeLink[], ctx: StyleCtx): string => {
  const prev = ctx.lastNonEmpty;
  if (line.startsWith('# ')) {
    return `\x1b[1m\x1b[44m\x1b[97m  ${line.slice(2)}  \x1b[0m`;
  }
  if (line.startsWith('## ')) {
    return `\x1b[1m\x1b[36m${line}\x1b[0m`;
  }
  if (prev.startsWith('## ') && line.includes(' · ')) {
    return `\x1b[36m${line}\x1b[0m`;
  }
  if (line.trim() === '---') {
    return `\x1b[2m\x1b[90m${line}\x1b[0m`;
  }

  const company = line.match(COMPANY_LINE);
  if (company) {
    const [, name, title] = company;
    return `\x1b[32m▸\x1b[0m \x1b[1m\x1b[97m${name}\x1b[0m · ${title}`;
  }

  if (DATE_LINE.test(line)) {
    return `\x1b[2m\x1b[90m${line}\x1b[0m`;
  }

  const bullet = line.match(BULLET_LINE);
  if (bullet) {
    return `  \x1b[2m\x1b[90m•\x1b[0m ${bullet[1]}`;
  }

  if (CONTINUATION_LINE.test(line)) return line;

  if (line.startsWith('Earlier:')) {
    const rest = line.slice('Earlier:'.length);
    return `\x1b[1m\x1b[33mEarlier:\x1b[0m\x1b[2m\x1b[90m${rest}\x1b[0m`;
  }
  if (ctx.isEarlierContinuation) {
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
    if (isLinkable && linkIdx >= 0) {
      const url = links[linkIdx].url;
      const linked = hyperlink(url, trimmed);
      const tag = `\x1b[2m(${linkIdx + 1})\x1b[0m`;
      return `\x1b[1m\x1b[33m${key}:\x1b[0m${spaces}${linked} ${tag}`;
    }
    return `\x1b[1m\x1b[33m${key}:\x1b[0m${spaces}${value}`;
  }

  return line;
};

/** Styled resume lines. `cat resume.md` prints these joined; GH0ST streams
 *  them one by one. */
export const renderResumeLines = (md: string): string[] => {
  const links = resumeLinks(md);
  const lines = md.split('\n');
  const out: string[] = [];
  const ctx: StyleCtx = { lastNonEmpty: '', isEarlierContinuation: false };
  let prevRaw = '';
  for (const line of lines) {
    ctx.isEarlierContinuation = prevRaw.startsWith('Earlier:');
    out.push(styleResumeLine(line, links, ctx));
    if (line !== '') ctx.lastNonEmpty = line;
    prevRaw = line;
  }
  // Preserve the trailing blank line if the source ended with `\n`.
  if (md.endsWith('\n') && out[out.length - 1] !== '') out.push('');
  return out;
};
