# react-terminal

[![CI](https://github.com/zavjs/react-terminal/actions/workflows/ci.yml/badge.svg)](https://github.com/zavjs/react-terminal/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@zavjs/react-terminal)](https://www.npmjs.com/package/@zavjs/react-terminal)
![license](https://img.shields.io/badge/license-MIT-blue)

A browser terminal you can drop into any React app. It has a virtual filesystem, a real lexer (quotes, redirects), 15 Unix-style commands, ANSI color output, themes, draggable tabs with split view, long-running programs with their own stdin, and an API for adding your own commands.

**[Live demo](https://zavjs.github.io/react-terminal/)**

![Demo: mkdir, touch, echo > file, grep -rn, theme switch](docs/demo.gif)

## Use it for

- Interactive tutorials and docs for CLI tools
- A portfolio or landing page people can explore by typing
- Teaching shell basics without a real machine

## Install

```bash
npm install @zavjs/react-terminal
```

```tsx
import Terminal from '@zavjs/react-terminal';
import '@zavjs/react-terminal/dist/style.css';

export default function App() {
  return <Terminal username="ada" machineName="lovelace" />;
}
```

## Add your own commands

A command is a plain object. `execute` gets the raw arguments and the current state, and returns what changed. It never mutates anything.

```tsx
import Terminal, { type Command } from '@zavjs/react-terminal';

const whoami: Command = {
  name: 'whoami',
  description: 'whoami: who you are talking to',
  execute: () => ({ output: 'Henri, full-stack engineer. Try `ls projects`.' }),
};

<Terminal commands={[whoami]} initialTree={{ projects: { type: 'dir', contents: {} } }} />;
```

Return `{ tree }` to change files, `{ cwd }` to move, `{ output }` or `{ error }` to print, `{ clear: true }` to clear the screen.

## Built-in commands

`ls` `cd` `pwd` `mkdir` `touch` `cat` `echo` `rm -rf` `mv` `cp` `grep -inrv` `history` `ping` `clear` `help`

Plus `>` and `>>` redirects, brace expansion (`touch {a,b,c}.txt`), Tab completion for commands and paths, command history (up/down), Ctrl+C to interrupt or clear input, Ctrl+L to clear the screen, Ctrl+, (Cmd+, on macOS) to open settings.

## Long-running programs

Any command can return `{ program }` to take over the shell. A program owns stdin, prints with its own `write`/`print`, can read a line via `await ctx.prompt()`, listens for Ctrl+C through `ctx.signal`, and is free to run until it resolves. The same contract powers background `services` and lets a command like `ping` loop until interrupted.

```tsx
const ping: Command = {
  name: 'ping',
  description: 'ping: send ICMP echo requests. `ping <host>`',
  execute: (argv) => ({
    program: {
      name: 'ping',
      async run(ctx) {
        const host = argv[0] ?? 'localhost';
        let seq = 0;
        while (!ctx.signal.aborted) {
          await ctx.sleep(1000);
          ctx.print(`64 bytes from ${host}: icmp_seq=${seq++} ttl=64 time=1 ms`);
        }
      },
    },
  }),
};
```

`ProgramCtx` also exposes `setPrompt`, `setEcho`, `setCompleter`, `setTitle`, `onInterrupt`, `exit`, and a shared `bus` for cross-program events.

## Tabs and split view

Pass `tabs` to render a tab bar. Each tab owns its own program, input history, prompt, title, and unread indicator. Tabs share the filesystem and bus.

```tsx
<Terminal
  tabs={[
    { label: 'shell', key: 'shell' },
    { label: 'logs', key: 'logs', program: logsTail },
  ]}
  initialLayout={{ direction: 'row', panes: ['shell', 'logs'], ratio: 0.5 }}
/>
```

Drag a tab onto one of the four edge zones (top, bottom, left, right) of the pane to open a split in that direction; drop it in the center band to collapse back to a single pane. `initialLayout` seeds a split at mount: entries are `TabConfig.key` values or indices into `tabs[]`.

## Window chrome

The window around the terminal (frame, title bar, controls, tab strip, settings gear) is a separate layer from the text profile. Pick a preset with `chrome`, and style with attribute selectors.

```tsx
<Terminal />                                   // 'mac-modern' (default), today's look
<Terminal chrome="mac-classic" />              // Mac OS 9 "Platinum"
<Terminal chrome="none" />                     // no frame, for inline embeds
<Terminal chrome="none" className="my-window" />
```

- **`mac-modern`**: today's rounded dark window with red/yellow/green dots.
- **`mac-classic`**: the Mac OS 9 **Platinum** appearance: pinstripes, square tab cards, sunken panes. Chicago and Charcoal can't be redistributed; the preset falls back to `Inter, sans-serif`. Host pages that want the real feel can load a free lookalike (e.g. ChiKareGo2) and apply it via `className` on the terminal.
- **`none`**: no window frame. When tabs are on, a minimal tab row with structural styles only. For sites that want to style the whole thing themselves.

### Styling with attribute selectors

Every public element carries a `data-part`, and states are `data-*` attributes. Preset rules are declared inside `:where(...)`, so they have zero specificity and your own selectors win without `!important`.

```css
.my-window [data-part="tab"][data-active] { background: #222; }
.my-window [data-part="tab"][data-unread] { color: orange; }
```

**Parts**

| Part | Description |
| --- | --- |
| `window` | root element, holds `data-chrome` |
| `titleBar` | everything above the panes |
| `control` | one window control; see `data-control` |
| `title` | window title |
| `tabList` | tab strip |
| `tab` | one tab |
| `tabAdd` | new-tab `+` button |
| `settingsButton` | gear |
| `splitter` | split-view divider |

**State attributes**

| Attribute | On | Meaning |
| --- | --- | --- |
| `data-chrome` | `window` | active preset |
| `data-control` | `control` | `close`, `minimize`, `zoom` |
| `data-active` | `tab` | the focused tab |
| `data-unread` | `tab` | the tab has unread output |
| `data-focused` | (unnamed pane element) | the pane holding the focused tab, in split view. Target with `[data-focused]`. |

Window controls are decorative. Tab switching, drag-and-drop, split view and keyboard navigation (arrow keys, Home/End, Enter, Delete) all stay inside the library.

## Talking to the page

The terminal keeps its own layout state and tells the page what changed, like `<video>` does with `play` / `pause` / `timeupdate`. Pair the `onLayoutChange` event with an imperative `ref` handle to observe tabs and drive focus, split and swap without owning the state.

```tsx
import { useRef, useState } from 'react';
import Terminal, { type TerminalHandle, type TerminalLayout } from '@zavjs/react-terminal';

function App() {
  const term = useRef<TerminalHandle>(null);
  const [layout, setLayout] = useState<TerminalLayout | null>(null);

  return (
    <>
      <Terminal
        ref={term}
        tabs={[
          { label: 'irc #ops', key: 'comms' },
          { label: 'operative@mainframe', key: 'shell' },
        ]}
        onLayoutChange={setLayout}
      />
      <button onClick={() => term.current?.focusTab('shell')}>shell</button>
      <button onClick={() => term.current?.split('column')}>split</button>
      <button onClick={() => term.current?.swap()}>swap</button>
    </>
  );
}
```

**Snapshot** (`TerminalLayout`): `tabs: { key, label, active, visible, unread }[]`, `activeTab: string`, `split: { direction, first, second, ratio } | null`, `narrow: boolean`. Snapshots are deep-frozen; the same object is passed again when nothing changed.

**Event** (`onLayoutChange`): fires once after mount with the initial snapshot, then after every real change. Not called for no-op actions. Ratio drags publish once at pointer release; keyboard nudges publish immediately. Under StrictMode the initial call may fire twice in development.

**Handle** (`TerminalHandle`): `getLayout()`, `focusTab(key)`, `newTab({ label?, program?, key? })`, `closeTab(key)`, `split(direction, { with? })`, `swap()`, `unsplit()`, `setRatio(ratio)`, `run(key, line, options?)`. Each layout command returns `true` when it changed the layout and `false` when it was a no-op (unknown key, `swap` without a split, closing the last tab). `newTab` returns the key it actually used (requested keys already issued in this session are ignored with a dev warn), or `''` when tabs are disabled. Commands never throw and never remount a pane.

### `run(key, line, options?)`

Types a line into the target tab and presses Enter — think `tmux send-keys`: a Ctrl-U worth of clear, then the text, then Enter. The line goes where a visitor's keystroke would:

- the shell, if nothing owns stdin;
- the current program's `ctx.prompt()`, when one is waiting;
- the program's typeahead queue, when none is waiting (the program consumes it at its next `prompt()`).

```ts
type RunOptions = {
  typed?: boolean | { delay: number };  // true = 40ms/char, {delay} = custom. Omitted = instant.
  focus?: boolean;                       // default true: bring the target forward before typing.
  signal?: AbortSignal;                  // cancels the run; see below for post-Enter behavior.
};

type RunResult =
  | { status: 'ready' }
  | { status: 'refused'; reason: 'unknown-tab' | 'locked' | 'multiline' }
  | { status: 'aborted' };
```

`run()` resolves `{ status: 'ready' }` as soon as the pane is able to accept the next line: the shell prompt is back, a program launched by the command reached `ctx.prompt()`, that program exits, or the submitted line was handed to a running program. `refused` means the run never typed anything.

`aborted` means the host stopped waiting — fired by a keydown or pointerdown inside the pane, `options.signal`, a tab close, or a Terminal unmount. **Before Enter** (during the typed loop) the submit never fires and partial characters stay on the edit line for the visitor to finish. **After Enter** the line has already been submitted and any launched program keeps running on its own schedule; `aborted` only tells you `run()` stopped waiting for readiness, not that the submit was undone.

Two `run()` calls on the same key queue in order. Two on different keys run in parallel.

```tsx
async function demo() {
  await term.current!.focusTab('shell');
  const a = term.current!.run('shell', 'ls', { typed: true });
  const b = term.current!.run('shell', 'cat notes.md');  // waits its turn
  await Promise.all([a, b]);
}
```

With `tabs={false}`, the single pane's key is whatever `getLayout().tabs[0].key` returns.

## How it works

```
input ─▶ lex() ─▶ parse() ─▶ { argv, redirects } ─▶ command.execute(argv, ctx) ─▶ applyRedirects() ─▶ new tree + output
```

- **One-pass lexer.** Quotes and operators are handled in a single pass that emits typed tokens. Adding pipes or `&&` means adding a token, not another parser.
- **Pure commands.** `runCommand` has no React in it, so every command is tested with plain inputs and outputs.
- **Immutable tree.** Each command returns a new filesystem tree, so history, undo and snapshots are cheap.
- **Thin UI.** `useTerminal` holds state; `<Terminal>` only renders.

The reasoning behind each design change is in [CHANGELOG.md](CHANGELOG.md).

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `commands` | `Command[]` | built-ins only |
| `initialTree` | `Tree` | empty |
| `tree`, `onTreeChange` | controlled `Tree` + change handler | uncontrolled |
| `username`, `machineName` | `string` | `user`, `computer` |
| `onCommand` | `(command, result) => void` | none |
| `tabs` | `true \| TabConfig[]`, read once at mount | single shell tab |
| `initialLayout` | `InitialLayout`, split-view seed, read once at mount | single pane |
| `services` | `Program[]`, headless, bus-only, read once at mount | none |
| `bus` | shared event bus (`Bus<Events>`) | internal bus |
| `profiles`, `profile`, `onProfileChange` | themes | built-in profile |
| `settingsDisplay` | `'modal' \| 'drawer'` | `'modal'` |
| `chrome` | `ChromePreset`, window look | `'mac-modern'` |
| `className` | `string`, applied to the window root | none |
| `onLayoutChange` | `(layout: TerminalLayout) => void` | none |
| `ref` | `TerminalHandle` imperative handle | none |

## Development

```bash
npm install
npm run dev        # demo at localhost:5173
npm test           # vitest
npm run typecheck
```

## Roadmap

Pipes (`cat notes.txt | grep todo`), context-aware Tab completion (flags, `cd`-only-dirs), more `grep` flags, and a `run()` API so an outer page can type into the terminal. See [backlog.md](backlog.md).

## License

MIT
