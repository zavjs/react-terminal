import type { TerminalProfile } from '../../terminal';

const matrix: TerminalProfile = {
  name: 'Matrix',
  text: {
    background: '#0a0a0a',
    foreground: '#4e9a06',
    font: {
      family: "'Share Tech Mono', 'Courier New', monospace",
      size: 16,
    },
    cursorStyle: 'block',
  },
};

export default matrix;
