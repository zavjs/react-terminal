import { Command } from '../types';
import { parseArgs } from '../utils/parseArgs';
import { resolvePath } from '../utils/path';
import { makeFile } from '../utils/makeFile';

const touch: Command = {
  name: 'touch',
  description: "touch: create a file  —  `touch <name>` or `touch a.ext b.ext`",
  execute(argv, { tree, cwd }) {
    const { args } = parseArgs(argv);
    if (!args.length) return { error: 'touch: missing operand' };
    let current = tree;
    for (const arg of args) {
      const absolute = resolvePath(cwd, arg);
      if (absolute.length === 0) return { error: `touch: ${arg}: cannot touch root` };
      const file = absolute[absolute.length - 1];
      const parts = absolute.slice(0, -1);
      const result = makeFile(current, parts, file);
      if (typeof result === 'string') return { error: result };
      current = result;
    }
    return { tree: current };
  },
};

export default touch;
