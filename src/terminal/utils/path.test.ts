import { describe, it, expect } from 'vitest';
import { getNodeAtPath, resolvePath } from './path';
import { Tree } from '../types';

const dir = (contents: Tree = {}): Tree[string] => ({ type: 'dir', contents });
const file = (): Tree[string] => ({ type: 'file', content: '' });

describe('getNodeAtPath', () => {
  const tree: Tree = { src: dir({ utils: dir() }) };

  it('returns root tree for empty path', () => {
    expect(getNodeAtPath(tree, [])).toEqual(tree);
  });

  it('returns contents of existing directory', () => {
    expect(getNodeAtPath(tree, ['src'])).toEqual({ utils: dir() });
  });

  it('returns null for nonexistent path', () => {
    expect(getNodeAtPath(tree, ['nonexistent'])).toBeNull();
  });

  it('returns null when segment is a file not a dir', () => {
    const t: Tree = { 'index.ts': file() };
    expect(getNodeAtPath(t, ['index.ts'])).toBeNull();
  });
});

describe('resolvePath', () => {
  it('returns cwd for empty input', () => {
    expect(resolvePath(['a', 'b'], '')).toEqual(['a', 'b']);
  });

  it('resolves plain relative segment against cwd', () => {
    expect(resolvePath(['a'], 'b')).toEqual(['a', 'b']);
  });

  it('resolves nested relative path', () => {
    expect(resolvePath(['a'], 'b/c')).toEqual(['a', 'b', 'c']);
  });

  it('treats leading / as absolute', () => {
    expect(resolvePath(['a', 'b'], '/x/y')).toEqual(['x', 'y']);
  });

  it('treats ~ as root', () => {
    expect(resolvePath(['a', 'b'], '~')).toEqual([]);
  });

  it('treats ~/x as absolute from root', () => {
    expect(resolvePath(['a', 'b'], '~/x/y')).toEqual(['x', 'y']);
  });

  it('pops a segment on ..', () => {
    expect(resolvePath(['a', 'b'], '..')).toEqual(['a']);
  });

  it('chains .. traversal', () => {
    expect(resolvePath(['a', 'b', 'c'], '../../x')).toEqual(['a', 'x']);
  });

  it('skips . segments', () => {
    expect(resolvePath(['a'], './b')).toEqual(['a', 'b']);
  });

  it('handles mixed . and .. in a single input', () => {
    expect(resolvePath(['a', 'b'], './c/../d')).toEqual(['a', 'b', 'd']);
  });

  it('cannot escape above root with ..', () => {
    expect(resolvePath([], '..')).toEqual([]);
  });

  it('cannot escape above root through chained ..', () => {
    expect(resolvePath(['a'], '../../..')).toEqual([]);
  });

  it('filters empty segments from double slashes', () => {
    expect(resolvePath(['a'], 'b//c')).toEqual(['a', 'b', 'c']);
  });
});
