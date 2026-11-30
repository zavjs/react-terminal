import { Command, isDir } from '../types';
import { getNodeAtPath, resolvePath } from '../utils/path';

const ls: Command = {
  name: 'ls',
  description: 'ls: list directory contents  —  `ls` or `ls <path>`',
  execute(argv, { tree, cwd }) {
    const arg = argv[0];
    const target = arg ? resolvePath(cwd, arg) : cwd;

    if (target.length === 0) {
      const entries = Object.entries(tree).map(([name, n]) => isDir(n) ? `${name}/` : name);
      return { output: entries.length ? entries.join('  ') : '' };
    }

    const parent = getNodeAtPath(tree, target.slice(0, -1));
    const self = parent?.[target[target.length - 1]];

    if (!self) return { error: `ls: ${arg}: No such file or directory` };
    if (!isDir(self)) return { output: arg ?? target[target.length - 1] };

    const node = self.contents;
    const entries = Object.entries(node).map(([name, n]) => isDir(n) ? `${name}/` : name);
    return { output: entries.length ? entries.join('  ') : '' };
  },
};

export default ls;
