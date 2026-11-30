import { describe, it, expect } from 'vitest';
import ls from './ls';
import { resolveCommands } from './index';
import { Tree } from '../types';

const ctx = (tree: Tree = {}, cwd: string[] = []) => ({
  tree,
  cwd,
  allCommands: resolveCommands(),
});

describe('ls', () => {
  it('lists root contents', () => {
    const tree: Tree = { src: { type: 'dir', contents: {} } };
    const result = ls.execute([], ctx(tree));
    expect(result.output).toBe('src/');
  });

  it('lists contents of cwd', () => {
    const tree: Tree = {
      src: { type: 'dir', contents: { 'index.ts': { type: 'file', content: '' } } },
    };
    const result = ls.execute([], ctx(tree, ['src']));
    expect(result.output).toBe('index.ts');
  });

  it('returns empty string for empty directory', () => {
    const result = ls.execute([], ctx({}));
    expect(result.output).toBe('');
  });

  it('lists contents of a path argument', () => {
    const tree: Tree = {
      src: { type: 'dir', contents: { 'index.ts': { type: 'file', content: '' } } },
    };
    const result = ls.execute(['src'], ctx(tree));
    expect(result.output).toBe('index.ts');
  });

  it('lists via ../ from a sibling cwd', () => {
    const tree: Tree = {
      intel: { type: 'dir', contents: {} },
      archive: { type: 'dir', contents: { 'a.md': { type: 'file', content: '' } } },
    };
    const result = ls.execute(['../archive'], ctx(tree, ['intel']));
    expect(result.output).toBe('a.md');
  });

  it('lists via ~ from a deep cwd', () => {
    const tree: Tree = { src: { type: 'dir', contents: {} } };
    const result = ls.execute(['~'], ctx(tree, ['src']));
    expect(result.output).toBe('src/');
  });

  it('lists via absolute path', () => {
    const tree: Tree = {
      src: { type: 'dir', contents: { 'index.ts': { type: 'file', content: '' } } },
    };
    const result = ls.execute(['/src'], ctx(tree, ['other']));
    expect(result.output).toBe('index.ts');
  });

  it('returns error for nonexistent path', () => {
    const result = ls.execute(['missing'], ctx({}));
    expect(result.error).toMatch(/No such file or directory/);
  });
});
