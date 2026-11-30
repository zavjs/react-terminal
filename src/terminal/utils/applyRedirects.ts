import { Tree } from '../types';
import { writeFile, getFileContent } from './writeFile';
import { resolvePath } from './path';
import type { Redirect } from './lex';

export const applyRedirects = (
  tree: Tree,
  cwd: string[],
  redirects: Redirect[],
  output: string | string[] | undefined
): Tree | string => {
  if (!redirects.length || output === undefined) return tree;

  const content = Array.isArray(output) ? output.join('\n') : output;
  let current = tree;

  for (const { op, target } of redirects) {
    const absolute = resolvePath(cwd, target);
    if (absolute.length === 0) return `${target}: Is a directory`;

    const fileName = absolute[absolute.length - 1];
    const dirPath = absolute.slice(0, -1);

    const finalContent = op === '>>'
      ? getFileContent(current, dirPath, fileName) + content
      : content;

    const result = writeFile(current, dirPath, fileName, finalContent);
    if (typeof result === 'string') return result;
    current = result;
  }

  return current;
};
