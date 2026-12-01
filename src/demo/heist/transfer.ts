import { getNodeAtPath, resolvePath, isDir } from '../../terminal';
import type { Bus, Command } from '../../terminal';
import type { HeistEvents } from './events';

const CLOSE_TAB_DELAY_MS = 2000;
const ACK_WAIT_MS = 5000;

export const transfer: Command = {
  name: 'transfer',
  description: 'transfer <file> <target>  –  transmit a file to an operative',
  execute(argv, { tree, cwd }) {
    const [file, target] = argv;
    if (!file || !target) return { error: 'usage: transfer <file> <target>' };
    if (target !== 'GH0ST') return { error: `transfer: unknown operative: ${target}` };

    const absolutePath = resolvePath(cwd, file);
    const fileName = absolutePath[absolutePath.length - 1];
    const dirPath = absolutePath.slice(0, -1);
    const dir = getNodeAtPath(tree, dirPath);
    const node = fileName ? dir?.[fileName] : undefined;

    if (!node) return { error: `transfer: ${file}: no such file` };
    if (isDir(node)) return { error: `transfer: ${file}: is a directory` };

    const content = node.content;

    return {
      program: {
        name: 'transfer',
        async run(ctx) {
          const bus = ctx.bus as Bus<HeistEvents>;
          ctx.print(`initiating transfer: \x1b[33m${file}\x1b[0m → \x1b[36m${target}\x1b[0m`);
          await ctx.sleep(500);
          ctx.print('establishing secure channel...');
          await ctx.sleep(600);
          ctx.print('encrypting payload...');
          await ctx.sleep(600);
          ctx.print('transmitting:');

          const width = 24;
          const drawBar = (pct: number) => {
            const n = Math.round((pct / 100) * width);
            const bar =
              '\x1b[32m' + '█'.repeat(n) +
              '\x1b[90m' + '░'.repeat(width - n) + '\x1b[0m';
            ctx.write(`\r\x1b[2K  [${bar}] ${String(pct).padStart(3, ' ')}%`);
          };

          drawBar(0);
          let pct = 0;
          while (pct < 100) {
            const stall = Math.random() < 0.15;
            await ctx.sleep(stall ? 600 + Math.floor(Math.random() * 500) : 90 + Math.floor(Math.random() * 280));
            const jump = Math.min(100 - pct, 3 + Math.floor(Math.random() * 14));
            pct += jump;
            drawBar(pct);
          }
          ctx.write('\n');
          ctx.print('\x1b[32m✓ transfer complete\x1b[0m');
          bus.send('transfer:complete', { filename: file, content });

          // Wait for the receiver to accept or reject before deciding what
          // happens next. Only ack closes the tab; reject (or timeout) lets
          // the player try again from the shell.
          const outcome = await new Promise<'ack' | 'reject' | 'timeout'>((resolve) => {
            let settled = false;
            const settle = (value: 'ack' | 'reject' | 'timeout') => {
              if (settled) return;
              settled = true;
              offAck();
              offReject();
              clearTimeout(timer);
              resolve(value);
            };
            const offAck = bus.on('transfer:ack', () => settle('ack'));
            const offReject = bus.on('transfer:reject', () => settle('reject'));
            const timer = setTimeout(() => settle('timeout'), ACK_WAIT_MS);
          });

          if (outcome === 'ack') {
            await ctx.sleep(CLOSE_TAB_DELAY_MS);
            ctx.exit();
          }
        },
      },
    };
  },
};
