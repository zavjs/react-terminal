import { describe, it, expect } from 'vitest';
import { RESUME_MD, resumeLinks, renderResumeLines } from './resume';
import { heistTree } from './tree';
import type { FileNode } from '../../terminal';

const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');

describe('resume.ts', () => {
  it('RESUME_MD contains no em dashes', () => {
    expect(RESUME_MD).not.toMatch(/—/);
  });

  it('resumeLinks picks up each Key: value in document order with correct schemes', () => {
    const links = resumeLinks(RESUME_MD);
    expect(links.map(l => l.label)).toEqual(['GitHub', 'LinkedIn', 'Email', 'Website']);
    expect(links[0].url).toBe('https://github.com/zavjs');
    expect(links[1].url).toBe('https://linkedin.com/in/henrizav');
    expect(links[2].url).toBe('mailto:henri.zavareze@gmail.com');
    expect(links[3].url).toBe('https://zavjs.github.io');
  });

  it('renderResumeLines wraps every link with OSC 8 and tags it with the matching (n)', () => {
    const lines = renderResumeLines(RESUME_MD);
    const text = lines.join('\n');
    const links = resumeLinks(RESUME_MD);
    links.forEach((l, i) => {
      const expectedOpen = `\x1b]8;;${l.url}\x07`;
      expect(text).toContain(expectedOpen);
      // `(n)` tag matches document order (1-based).
      expect(text).toContain(`(${i + 1})`);
    });
  });

  it('the subtitle is bold cyan and the skills line below it (after a blank) is cyan, not bold', () => {
    const lines = renderResumeLines(RESUME_MD);
    const subIdx = lines.findIndex(l => stripAnsi(l) === '## Senior Full-Stack Engineer');
    expect(subIdx).toBeGreaterThan(0);
    expect(lines[subIdx]).toMatch(/\x1b\[1m/);
    const skills = lines[subIdx + 2]; // blank line between
    expect(stripAnsi(skills)).toContain(' · ');
    expect(skills).toContain('\x1b[36m');
    expect(skills).not.toMatch(/\x1b\[1m/);
  });

  it('▸ Company · Title puts ▸ in green and company in bold bright white', () => {
    const lines = renderResumeLines(RESUME_MD);
    const schoolinks = lines.find(l => l.includes('SchooLinks'));
    expect(schoolinks).toBeDefined();
    expect(schoolinks!).toContain('\x1b[32m▸\x1b[0m');
    expect(schoolinks!).toContain('\x1b[1m\x1b[97mSchooLinks\x1b[0m');
    expect(stripAnsi(schoolinks!)).toContain('· Senior Software Engineer');
  });

  it('date lines render dim; bullet continuation lines are not mistaken for dates', () => {
    const lines = renderResumeLines(RESUME_MD);
    const dateIdx = lines.findIndex(l => stripAnsi(l) === '  Jul 2024 – Sep 2026');
    expect(dateIdx).toBeGreaterThan(0);
    expect(lines[dateIdx]).toContain('\x1b[2m\x1b[90m');
    // A bullet continuation like `    with Google and Microsoft calendar sync`
    // renders as plain text (no dim).
    const continuation = lines.find(l => stripAnsi(l).startsWith('    with Google'));
    expect(continuation).toBeDefined();
    expect(continuation!).not.toContain('\x1b[2m');
  });

  it('bullet lines dim only the bullet glyph, not the text', () => {
    const lines = renderResumeLines(RESUME_MD);
    const bullet = lines.find(l => stripAnsi(l).startsWith('  • Built a Meeting'));
    expect(bullet).toBeDefined();
    expect(bullet!).toMatch(/^  \x1b\[2m\x1b\[90m•\x1b\[0m /);
  });

  it('Earlier: paragraph: label bold yellow, continuation dim', () => {
    const lines = renderResumeLines(RESUME_MD);
    const earlier = lines.find(l => l.startsWith('\x1b[1m\x1b[33mEarlier:'));
    expect(earlier).toBeDefined();
    const idx = lines.indexOf(earlier!);
    expect(lines[idx + 1]).toContain('\x1b[2m\x1b[90m');
  });

  it('resume.md file in the tree contains OSC 8 open sequences', () => {
    const node = heistTree['resume.md'] as FileNode;
    expect(node.content).toContain('\x1b]8;;https://github.com/zavjs\x07');
    expect(node.content).toContain('\x1b]8;;mailto:henri.zavareze@gmail.com\x07');
  });
});
