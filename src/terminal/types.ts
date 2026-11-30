import type { ParsedArgs } from './utils/parseArgs';
export type { ParsedArgs };

export type FileNode = { type: 'file'; content: string };
export type DirNode = { type: 'dir'; contents: Tree };
export type TreeNode = FileNode | DirNode;
export type Tree = Record<string, TreeNode>;

export function isDir(node: TreeNode): node is DirNode {
  return node.type === 'dir';
}

export type Bus<Events extends Record<string, unknown> = Record<string, unknown>> = {
  send<K extends keyof Events & string>(event: K, payload?: Events[K]): void;
  on<K extends keyof Events & string>(event: K, handler: (payload?: Events[K]) => void): () => void;
};

export type ProgramCtx = {
  argv: string[];
  /** Write a raw chunk to stdout with no implied newline. Honors `\n`,
   * `\r`, `\x1b[K`, `\x1b[2K`, and SGR (`\x1b[...m`) like a real terminal. */
  write(chunk: string): void;
  /** Convenience: `write(text + '\n')`. */
  print(text: string): void;
  printError(text: string): void;
  prompt(label?: string): Promise<string>;
  sleep(ms: number): Promise<void>;
  signal: AbortSignal;
  tree: Tree;
  bus: Bus;
  setPrompt(label: string): void;
  setEcho(on: boolean): void;
  setCompleter(fn: ((input: string) => string[]) | null): void;
  onInterrupt(handler: () => void): void;
  setTitle(title: string): void;
  /** Request the owning tab be closed. No-op for background services. */
  exit(): void;
};

export type Program = {
  name: string;
  run(ctx: ProgramCtx): Promise<number | void>;
};

export type CommandResult = {
  tree?: Tree;
  cwd?: string[];
  output?: string | string[];
  error?: string;
  clear?: boolean;
  program?: Program;
};

export type CommandContext = {
  tree: Tree;
  cwd: string[];
  allCommands: Record<string, Command>;
  history?: string[];
};

export type Command = {
  name: string;
  description: string;
  disabled?: boolean;
  execute: (argv: string[], ctx: CommandContext) => CommandResult;
};

export type LogEntry =
  | { id: string; type: 'output'; text: string }
  | { id: string; type: 'error'; text: string }
  | { id: string; type: 'echo'; prompt: string; command: string };

export type CursorStyle = 'block' | 'underline' | 'vertical-bar';

export type TerminalFont = {
  family: string;
  size: number;
};

export type TerminalTextSettings = {
  background: string;
  foreground: string;
  font: TerminalFont;
  cursorStyle: CursorStyle;
};

export type TerminalTabsSettings = {
  fontSize?: number;
  paddingX?: number;
};

export type TerminalProfile = {
  name: string;
  text: TerminalTextSettings;
  tabs?: TerminalTabsSettings;
  // future: window: TerminalWindowSettings;
  // future: keyboard: TerminalKeyboardSettings;
};

export type TabConfig = {
  label: string;
  program?: Program;
  /** Optional stable id usable by {@link InitialLayout} to reference this tab. */
  key?: string;
};

/** Mount-time split layout. Resolved once against the seeded tabs; later
 * state (closing a tab, dragging) overrides it. */
export type InitialLayout = {
  direction: 'row' | 'column';
  ratio?: number;
  /** Each entry is either a {@link TabConfig.key} or an index into `tabs[]`. */
  panes: [string | number, string | number];
};

export type ShellCommandEvent = {
  raw: string;
  command: string;
  argv: string[];
  cwd: string;
  ok: boolean;
};

export type TerminalProps = {
  commands?: Command[];
  username?: string;
  machineName?: string;
  initialTree?: Tree;
  tree?: Tree;
  onTreeChange?: (tree: Tree) => void;
  /**
   * Tab configuration. Read **once at mount**: changes after mount have
   * no effect. Pass `true` for a single default shell tab, or an array
   * of {@link TabConfig} to seed named tabs (each may bind a program).
   */
  tabs?: boolean | TabConfig[];
  /**
   * Headless background programs. Read **once at mount**: changes after
   * mount have no effect. Services share the bus but have no stdin and
   * no-op stdout — they exist to react to bus events.
   */
  services?: Program[];
  /**
   * Initial split layout. Read **once at mount** and ignored when `tabs`
   * is `false` or a single tab, or when a pane reference fails to resolve.
   */
  initialLayout?: InitialLayout;
  onCommand?: (command: string, result: CommandResult) => void;
  profiles?: TerminalProfile[];
  profile?: TerminalProfile;
  onProfileChange?: (profile: TerminalProfile) => void;
  settingsDisplay?: 'modal' | 'drawer';
  bus?: Bus;
};
