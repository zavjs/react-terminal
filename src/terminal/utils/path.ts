import { Tree, DirNode, isDir } from '../types';

const pathResolve = (parts: string[]): string[] => {
  if (parts[0] === '.' || parts[0] === '') return parts.slice(1);
  if (parts[0].startsWith('.')) {
    return parts.map((part, i) => (i === 0 ? part.slice(1) : part));
  }
  return parts;
};

export const getContentsList = (folderPath: string): string[] =>
  pathResolve(folderPath.split('/').filter(Boolean));

export const getFilePath = (pathToFile: string): string[] => {
  const parts = getContentsList(pathToFile);
  return parts.slice(0, -1);
};

export const getFileName = (pathToFile: string): string =>
  pathToFile.split('/').slice(-1)[0].trim();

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
