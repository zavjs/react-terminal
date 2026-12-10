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
  /** Replay as if typed: `true` → 40ms per character, `{ delay }` → that
   *  per-character delay in ms. Omitted (or `false`) submits instantly. */
  typed?: boolean | { delay: number };
  /** Bring the target tab forward before running, as `focusTab(key)` would.
   *  Default `true`, so the replay is visible — including on narrow (phone)
   *  layouts where only the active pane is shown. Pass `false` to run in
   *  the background; output marks the tab unread as usual. */
  focus?: boolean;
  /** Aborts the run before Enter has been pressed. Once the line has been
   *  submitted, cancellation goes through the owning program's own channels
   *  (Ctrl-C, exit, …). */
  signal?: AbortSignal;
};

/** Reason a `run()` was refused before anything was typed. */
export type RunRefusedReason = 'unknown-tab' | 'locked' | 'multiline';

/** Outcome of a `run()` call. `ready` means the pane is ready to accept the
 *  next line (the shell prompt is back, a program launched by the command
 *  is waiting at `ctx.prompt()`, that program has exited, or the line was
 *  handed to a running program / queued as typeahead). `refused` means the
 *  run never typed anything, with `reason` telling you why. `aborted` means
 *  the run was cancelled before the tab was ready — a keydown or pointer-down
 *  inside the pane, the external signal, a tab close or a Terminal unmount
 *  broke the wait. If the abort fires before Enter, the already-typed
 *  characters stay on the edit line for the visitor to finish; if it fires
 *  after Enter (mid-command), the line is already submitted — the status
 *  only reflects that the host stopped waiting, not that the submit was
 *  undone. */
export type RunResult =
  | { status: 'ready' }
  | { status: 'refused'; reason: RunRefusedReason }
  | { status: 'aborted' };

/** Imperative command handle for the layout. Every layout command returns
 *  `true` when it changed the layout and `false` when it was a no-op. With
 *  `tabs={false}` every layout command returns `false`. Commands never throw. */
export type TerminalHandle = {
  /** The current snapshot — the same object the last `onLayoutChange` call
   *  received. Reflects state at the last commit, not pending changes. */
  getLayout(): TerminalLayout;
  focusTab(key: string): boolean;
  /** Opens a new tab (optionally running `program`) and focuses it. Pass a
   *  `key` to assign a specific public key; if that key has already been
   *  issued in this session (live or closed), a dev-mode warning fires
   *  and a generated key is used instead — keys are never reused.
   *  Returns the key actually assigned, or `''` when tabs are disabled. */
  newTab(options?: { label?: string; program?: Program; key?: string }): string;
  closeTab(key: string): boolean;
  split(direction: 'row' | 'column', options?: { with?: string }): boolean;
  swap(): boolean;
  unsplit(): boolean;
  setRatio(ratio: number): boolean;
  /** Type a line into the target tab's input and submit it, as if the visitor
   *  had done so. Equivalent in spirit to `tmux send-keys`: a Ctrl-U worth of
   *  clear, then the text, then Enter.
   *
   *  `key` is the public tab key, like `focusTab(key)`. With `tabs={false}`,
   *  the single pane's key is whatever `getLayout().tabs[0].key` returns.
   *
   *  Resolves `{ status: 'ready' }` at the first of: the command finished
   *  and launched no program (prompt is back), a program it launched calls
   *  `ctx.prompt()`, that program exits, the line is handed to a running
   *  program's prompt, or it is queued as typeahead. The promise never
   *  rejects — use `RunResult` to distinguish success, refusal and abort. */
  run(key: string, line: string, options?: RunOptions): Promise<RunResult>;
};
