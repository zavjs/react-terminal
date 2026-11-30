import { describe, it, expect } from 'vitest';
import mkdir from './mkdir';
import { resolveCommands } from './index';
import { Tree } from '../types';

const ctx = (tree: Tree = {}, cwd: string[] = []) => ({
  tree,
  cwd,
  allCommands: resolveCommands(),
});

describe('mkdir', () => {
  it('creates a directory at root', () => {
    const result = mkdir.execute(['src'], ctx());
    expect(result.tree).toMatchObject({ src: { type: 'dir', contents: {} } });
  });

  it('creates a directory relative to cwd', () => {
    const tree: Tree = { src: { type: 'dir', contents: {} } };
    const result = mkdir.execute(['utils'], ctx(tree, ['src']));
    expect((result.tree?.src as any).contents.utils).toMatchObject({ type: 'dir' });
  });

  it('creates multiple directories via space-separated args', () => {
    const result = mkdir.execute(['src', 'lib'], ctx());
    expect(result.tree).toMatchObject({
      src: { type: 'dir' },
      lib: { type: 'dir' },
    });
  });

  it('returns error when no argument given', () => {
    const result = mkdir.execute([], ctx());
    expect(result.error).toBe('mkdir: missing operand');
  });

  it('returns error when parent does not exist', () => {
    const result = mkdir.execute(['src/utils'], ctx());
    expect(result.error).toMatch(/no such file or directory/);
  });

  it('creates a directory via ../', () => {
    const tree: Tree = { intel: { type: 'dir', contents: {} } };
    const result = mkdir.execute(['../archive'], ctx(tree, ['intel']));
    expect(result.tree).toMatchObject({ archive: { type: 'dir' } });
  });

  it('creates a directory via ~/', () => {
    const result = mkdir.execute(['~/archive'], ctx({}, ['deep']));
    expect(result.tree).toMatchObject({ archive: { type: 'dir' } });
  });

  it('creates a directory via absolute path', () => {
    const tree: Tree = { src: { type: 'dir', contents: {} } };
    const result = mkdir.execute(['/src/utils'], ctx(tree, ['other']));
    expect((result.tree?.src as any).contents.utils).toMatchObject({ type: 'dir' });
  });
});
