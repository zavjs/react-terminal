import { Command } from '../types';
import { parseArgs } from '../utils/parseArgs';
import { resolvePath } from '../utils/path';
import { makeTree } from '../utils/makeTree';

const mkdir: Command = {
  name: 'mkdir',
  description: "mkdir: create a directory  —  `mkdir <name>` or `mkdir a b`",
  execute(argv, { tree, cwd }) {
    const { args } = parseArgs(argv);
    if (!args.length) return { error: 'mkdir: missing operand' };
    let current = tree;
    for (const arg of args) {
      const absolute = resolvePath(cwd, arg);
      const result = makeTree(current, absolute);
      if (typeof result === 'string') return { error: result };
      current = result;
    }
    return { tree: current };
  },
};

export default mkdir;
