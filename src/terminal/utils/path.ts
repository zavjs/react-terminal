import { Tree, DirNode, isDir } from '../types';

export const getNodeAtPath = (tree: Tree, path: string[]): Tree | null =>
  path.reduce<Tree | null>((node, segment) => {
    if (!node || !node[segment] || !isDir(node[segment])) return null;
    return (node[segment] as DirNode).contents;
  }, tree);

export const resolvePath = (cwd: string[], input: string): string[] => {
  if (!input) return [...cwd];

  const isAbsolute = input.startsWith('/');
  const isHome = input === '~' || input.startsWith('~/');
  const base = isAbsolute || isHome ? [] : [...cwd];
  const stripped = isHome ? input.slice(1) : input;
  const segments = stripped.split('/').filter(Boolean);

  const resolved = [...base];
  for (const segment of segments) {
    if (segment === '.') continue;
    if (segment === '..') {
      resolved.pop();
      continue;
    }
    resolved.push(segment);
  }
  return resolved;
};
