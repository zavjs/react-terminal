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
  /** Write a raw chunk to stdout — honors `\n`, `\r`, erase-line, and SGR. */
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

/** Mount-time split layout; resolved once against the seeded tabs. */
export type InitialLayout = {
  direction: 'row' | 'column';
  ratio?: number;
  /** Each entry is a {@link TabConfig.key} or an index into `tabs[]`. */
  panes: [string | number, string | number];
};

export type TerminalLayoutTab = {
  key: string;
  label: string;
  active: boolean;
  visible: boolean;
  unread: boolean;
};

export type TerminalLayoutSplit = {
  direction: 'row' | 'column';
  first: string;
  second: string;
  ratio: number;
};

export type TerminalLayout = {
  tabs: ReadonlyArray<TerminalLayoutTab>;
  activeTab: string;
  split: TerminalLayoutSplit | null;
  narrow: boolean;
};

export type ChromePreset = 'mac-modern' | 'mac-classic' | 'none';

export type ChromePart =
  | 'window'
  | 'titleBar'
  | 'control'
  | 'title'
  | 'tabList'
  | 'tab'
  | 'tabAdd'
  | 'settingsButton'
  | 'splitter';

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
  /** Tab configuration. Read once at mount. */
  tabs?: boolean | TabConfig[];
  /** Headless background programs. Read once at mount. */
  services?: Program[];
  /** Initial split layout. Read once at mount. */
  initialLayout?: InitialLayout;
  onCommand?: (command: string, result: CommandResult) => void;
  profiles?: TerminalProfile[];
  profile?: TerminalProfile;
  onProfileChange?: (profile: TerminalProfile) => void;
  bus?: Bus;
  /** Shell login banner (message of the day). Printed once per shell session; may contain ANSI.
   *  `false` disables it. Default: the current "Last Login … / Press `help` …" lines.
   *  Read once at mount, like `tabs` and `services` — changing it later has no effect. */
  motd?: string | false | ((info: { lastLogin: string }) => string);
  /** Window-chrome preset. Default 'mac-modern'. */
  chrome?: ChromePreset;
  /** Extra class name applied to the window root. */
  className?: string;
  /** Called after mount with the initial layout, then whenever the layout
   *  changes. Fires in an effect after commit, never during render, and never
   *  for no-op reducer actions. Ratio drags publish once at pointer release. */
  onLayoutChange?: (layout: TerminalLayout) => void;
};

export type RunOptions = {
  /** `true` → 40ms per character; `{ delay }` → custom per-char delay.
   *  Omitted (or `false`) submits instantly. */
  typed?: boolean | { delay: number };
  /** Bring the target tab forward before running. Default `true`. */
  focus?: boolean;
  /** Cancels the run. Before Enter: stops typing, the submit never fires,
   *  partial text stays on the edit line. After Enter: the line has
   *  already been submitted and any launched program keeps running — the
   *  signal only short-circuits `run()`'s wait for readiness, which then
   *  resolves `aborted`. */
  signal?: AbortSignal;
};

/** Reason a `run()` was refused before anything was typed. */
export type RunRefusedReason = 'unknown-tab' | 'locked' | 'multiline';

/** Outcome of a `run()` call. `ready` means the pane can accept the next
 *  line, `refused` means nothing was typed, `aborted` means the host
 *  stopped waiting. See README for the full semantics. */
export type RunResult =
  | { status: 'ready' }
  | { status: 'refused'; reason: RunRefusedReason }
  | { status: 'aborted' };

/** Imperative handle on the terminal. Layout commands return `true` on
 *  change and `false` on a no-op; `tabs={false}` makes layout commands
 *  no-ops. Commands never throw. */
export type TerminalHandle = {
  /** Current frozen layout snapshot (matches the last `onLayoutChange`). */
  getLayout(): TerminalLayout;
  focusTab(key: string): boolean;
  /** Open and focus a new tab. `key` assigns a specific public key; a key
   *  already issued in this session (live or closed) is ignored with a
   *  dev-mode warning. Returns the actual key, or `''` if tabs are off. */
  newTab(options?: { label?: string; program?: Program; key?: string }): string;
  closeTab(key: string): boolean;
  split(direction: 'row' | 'column', options?: { with?: string }): boolean;
  swap(): boolean;
  unsplit(): boolean;
  setRatio(ratio: number): boolean;
  /** Type a line into the target tab and submit it, like `tmux send-keys`.
   *  Never rejects; inspect `RunResult` for success/refusal/abort. */
  run(key: string, line: string, options?: RunOptions): Promise<RunResult>;
};
