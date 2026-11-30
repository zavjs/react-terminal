import { Command, isDir } from '../types';
import { getNodeAtPath, resolvePath } from '../utils/path';

const cat: Command = {
  name: 'cat',
  description: 'cat: display file contents  —  `cat <file>`',
  execute(argv, { tree, cwd }) {
    const arg = argv[0];
    if (!arg) return { error: 'cat: missing operand' };

    const absolute = resolvePath(cwd, arg);
    if (absolute.length === 0) return { error: `cat: ${arg}: Is a directory` };

    const fileName = absolute[absolute.length - 1];
    const dir = getNodeAtPath(tree, absolute.slice(0, -1));
    const node = dir?.[fileName];

    if (!node) return { error: `cat: ${arg}: No such file or directory` };
    if (isDir(node)) return { error: `cat: ${arg}: Is a directory` };

    return { output: node.content };
  },
};

export default cat;
