import { Command } from '../types';
import { getNodeAtPath, resolvePath } from '../utils/path';

const cd: Command = {
  name: 'cd',
  description: "cd: change directory  —  `cd <path>` or `cd ..` to go up",
  execute(argv, { tree, cwd }) {
    const arg = argv[0];
    if (!arg) return { cwd: [] };

    const newCwd = resolvePath(cwd, arg);
    const node = getNodeAtPath(tree, newCwd);
    if (node === null) return { error: `cd: ${arg}: No such file or directory` };

    return { cwd: newCwd };
  },
};

export default cd;
