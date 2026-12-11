# Backlog

Priorities: **P1** next up, **P2** soon, **P3** nice to have. Each item names the real shell or terminal behavior it copies, so the browser version stays honest to how terminals work.

**Current focus: the portfolio demo.** While the heist site is the near-term goal, the demo's P1 items come first. Then exit status, pipes and line editing, then the completion work, then the screen model.

---

## Done

### Library
- [x] `help` and `help <command>`
- [x] "Unknown command: <command>" for anything not registered
- [x] `touch` and `mkdir`, one or many, with brace expansion (`touch {a,b,c}.txt`)
- [x] `ls` with a trailing `/` on directories
- [x] `rm`, `rm -r`, `rm -f`, `rm -rf`
- [x] `cd <dir>`, `cd path/to/dir`, `cd ..`, `cd ../..`, `cd ~`
- [x] `history`
- [x] ANSI color output (SGR basics, true color, strikethrough)
- [x] Carriage return and erase-line semantics (`ctx.write`, `\r`, `\x1b[2K`, `\x1b[K`) for in-place progress bars
- [x] OSC 8 hyperlinks, with a `hyperlink()` helper (http, https and mailto only)
- [x] Shell-owned login banner (`motd`): printed by the shell, not by programs
- [x] Tab completion, stage 1: command names, and file/dir paths in the last token
- [x] Programs API: foreground loop, `ProgramCtx`, abort via `signal`
- [x] Program-controlled prompt, echo and completer (`setPrompt`, `setEcho`, `setCompleter`)
- [x] Per-program input history and key isolation
- [x] `onInterrupt` trap and first-program exit policy
- [x] Headless background services and `shell:command` bus events
- [x] Tab title control and unread dot (`setTitle`)
- [x] `ProgramCtx.exit()` to close the owning tab
- [x] Split view: two tabs side by side (drag and drop, `initialLayout`, four edge drop zones, narrow-container collapse)
- [x] `run(command, { typed, tab })` on the imperative handle: type a command into a target pane and submit; keydown/click hands control back

### Demo
- [x] The heist: COMMS plus shell split, GH0ST story bot, `transfer` command, mission checklist
- [x] Simulated IRC stack: protocol, bus transport, in-browser ircd, generic client, ChanServ service bot
- [x] Resume as the payoff, with clickable links and a numbered fallback menu
- [x] Realistic tab titles (`irc #ops`, `operative@mainframe`)

---

## 1. Suggestions and autocomplete

The goal: a visitor who has never used a shell can still find their way by pressing Tab or reading the grey hint.

- [ ] **P1 · Per-command completion spec.** Commands declare what their arguments are, and the completer reads that instead of guessing. One spec powers completion, `--help` text and argument errors. *(bash `complete -F`, zsh `compdef`)*
  ```ts
  args: [{ kind: 'file' }, { kind: 'choice', values: ['GH0ST'] }],
  flags: { i: 'ignore case', n: 'line numbers', r: 'recursive', v: 'invert' },
  ```
  - [ ] `cd` completes directories only
  - [ ] `cat`, `rm`, `transfer` complete files only
  - [ ] Flag completion: `grep -` lists `-i -n -r -v` with their descriptions
  - [ ] Custom commands get completion for free from their spec (e.g. `transfer resume.md G` → `GH0ST`)
- [ ] **P1 · Show all matches on a second Tab.** First Tab completes the common prefix; the second prints every match in columns under the prompt. *(bash)*
- [ ] **P1 · Inline autosuggestion (ghost text).** As you type, the most recent matching history entry, or a completion when there is no history, appears in dim text after the cursor. → or End accepts it, Alt+→ accepts one word. *(fish, zsh-autosuggestions)*
- [ ] **P2 · Completion menu.** When there are several matches, Tab opens a small list under the prompt with descriptions. Arrow keys or repeated Tab move through it, Enter picks. *(zsh `menu-select`, fish pager)*
- [ ] **P2 · "Did you mean?" for typos.** `sl` → `Unknown command: sl. Did you mean ls?` using edit distance on command names and paths. *(zsh `correct`, Ubuntu `command-not-found`)*
- [ ] **P2 · Tilde and `..` in path completion** (`~/int<Tab>` → `~/intel/`)
- [ ] **P3 · Fuzzy matching** in completion and history search (`msn` finds `mission.txt`) *(fzf)*

## 2. Line editing (readline)

Muscle memory from real terminals should work here too, within what the browser allows.

- [ ] **P1 · Cursor movement:** ←/→, Home/End, Ctrl+A / Ctrl+E, Alt+B / Alt+F by word
- [ ] **P1 · Deletion:** Ctrl+U (to start), Ctrl+K (to end), Ctrl+W (previous word), Alt+D (next word)
- [ ] **P1 · Reverse history search:** Ctrl+R opens `(reverse-i-search)`, typing filters, Ctrl+R again goes further back, Enter runs, Esc cancels
- [ ] **P1 · Document browser-reserved shortcuts, with alternatives:**
  - Chrome won't let a page intercept Ctrl+W (close tab), Ctrl+T or Ctrl+N. Offer Alt+Backspace for delete-previous-word.
  - Ctrl+A must be caught on the input, or the browser selects the whole page.
  - On macOS, Alt+B / Alt+F / Alt+D type characters (`∫`, `ƒ`, `∂`). Match on `event.code`, not `event.key`.
- [ ] **P2 · History expansion:** `!!` (last command), `!n` (entry n), `!grep` (last command starting with grep), `sudo !!` joke-friendly
- [ ] **P2 · Persistent history** per profile in localStorage, capped at 500 entries *(HISTFILE, HISTSIZE)*
- [ ] **P2 · Up arrow filters by prefix:** type `cat` then ↑ to cycle only through `cat …` entries *(zsh `history-beginning-search-backward`)*
- [ ] **P3 · Multi-line input** with a trailing `\` and a `>` continuation prompt *(PS2)*

## 3. Shell semantics

Built on the process interface from the architecture proposal: programs receive stdin, stdout and stderr streams and return an exit code, and the shell wires them together. No ad-hoc shortcuts that would need redoing later.

- [ ] **P1 · Exit status.** Every command returns a code (0 or not). `$?` reads it, and the prompt can turn red after a failure. Do this first: `&&`, `||` and the red prompt all depend on it.
- [ ] **P1 · `&&`, `||` and `;`**
- [ ] **P1 · Pipes** (`cat notes.txt | grep todo`). Add a `|` token to the lexer; the shell connects one program's stdout to the next one's stdin. `cat` and `grep` read stdin when given no file.
- [ ] **P2 · Redirects:** `>`, `>>`, `2>`, `2>&1`, `<`, opened through the filesystem and handed to programs as streams
- [ ] **P2 · Globbing:** `*`, `?`, `[abc]` expanded against the tree before the command runs (`cat *.md`, `rm logs/*.log`)
- [ ] **P2 · Environment variables:** `$HOME`, `$PWD`, `$USER`, `export`, `env`, `unset`, and expansion inside double quotes but not single quotes
- [ ] **P2 · Backslash escapes** (`touch my\ file.txt`)
- [ ] **P3 · Aliases:** `alias ll='ls -la'`, `unalias`
- [ ] **P3 · Command substitution** (`echo "you are in $(pwd)"`)
- [ ] **P3 · Startup file:** run `~/.rc` on boot so a host app can seed aliases, variables and a welcome message from the filesystem itself *(.bashrc)*
- [ ] **P3 · Job control:** `command &`, `jobs`, `fg`, `kill %1`, built on the existing services model

## 4. Commands

- [ ] **P1 · `ls -l` and `ls -a`:** long format with size and modified time, and dotfiles hidden unless `-a`. Needs `mtime` and `size` on tree nodes.
- [ ] **P1 · `head` and `tail`** with `-n`
- [ ] **P2 · `more`-style pager:** prints one screen, then waits for Space (next page) or q (quit), in the current line-based output. Covers "output too long to read" until the full-screen `less` (section 8) exists. *(more)*
- [ ] **P2 · `tree`**, `find . -name "*.md"`, `wc -l`, `sort`, `uniq` (all become useful once pipes exist)
- [ ] **P2 · `cd -`** to return to the previous directory *(OLDPWD)*
- [ ] **P2 · `which` / `type`** to say whether a name is a built-in, a custom command or an alias
- [ ] **P3 · `whoami`, `date`, `uname`, `echo -e`, `true`, `false`, `sleep`**
- [ ] **P3 · `open <url|file>`** opening links in a new tab, for hosts that allow it
- [ ] grep extended flags, carried over:
  - [ ] `-l` filenames only · `-c` count · `-w` whole words · `-x` whole lines · `-o` only the match · `-m <n>` stop after n · `-F` fixed string
  - [ ] Context: `-A <n>`, `-B <n>`, `-C <n>`
  - [ ] `-e <pattern>` multiple patterns · `--include=<glob>` / `--exclude=<glob>`

## 5. Output and scrollback

- [ ] **P1 · "Jump to start of output" indicator.** When a command prints more than fits on screen, the view stays pinned to the bottom (as today) and a small **↑** button appears at the top edge. It stays visible until the first line of that output has scrolled into view, and clicking it scrolls straight there.
  - Mark the first output line of each command as it is written.
  - Watch that line with an `IntersectionObserver`; hide the button once it intersects.
  - The mirror case: if the reader has scrolled up and new output arrives, don't yank them to the bottom. Show a **↓ new output** button instead.
  - Reference: iTerm2 command marks, VS Code terminal's "scroll to previous command", Warp blocks, chat apps' unread banner.
- [ ] **P2 · Jump between prompts:** Cmd/Ctrl+↑ and ↓ move from one command to the next in scrollback *(iTerm2, VS Code)*
- [ ] **P2 · Find in scrollback:** Cmd/Ctrl+F with match highlighting
- [ ] **P2 · Copy last command's output** in one action (menu or shortcut)
- [ ] **P2 · Scrollback limit** (e.g. 5,000 lines) so long sessions stay fast
- [ ] **P3 · 256-color SGR** (`38;5;n` / `48;5;n`)
- [ ] **P3 · Blinking text:** SGR `5` and `6` (treated the same), `25` to stop. A CSS step animation, disabled under `prefers-reduced-motion`. Use sparingly: WCAG requires a way to stop blinking that lasts over 5 seconds. *(xterm, VTE)*
- [ ] **P3 · Cursor shape:** `\x1b[1 q`–`\x1b[6 q` for block, underline or bar, blinking or steady, alongside the profile's `cursorStyle`. *(DECSCUSR)*
- [ ] **P3 · `reset`** that also restores colors and prompt, separate from `clear`
- [ ] **P3 · Bell:** `\a` flashes the tab or the window border

## 6. Embedding API

- [x] **P1 · `run(command, { typed })`** so an outer page can type into the terminal, with an optional per-character delay. Powers the demo's Watch mode and clickable command chips.
- [ ] **P2 · `onReady`, `onExit`, `onOutput` events** for hosts that react to what happens inside
- [ ] **P3 · Read-only mode** for docs embeds that only play scripted sessions

## 7. Accessibility and touch

- [ ] **P1 · Touch key row.** Phone keyboards have no Tab, arrows or Ctrl, so completion and history are unreachable. Show a thin row above the on-screen keyboard: Tab, ↑, ↓, ←, →, Ctrl-C, Esc. Add tappable suggestion chips for completions. *(Termux extra keys)*
- [ ] **P1 · Screen readers:** output region with `aria-live="polite"`, each command's output announced once (not every streamed line), prompt labeled
- [ ] **P2 · Reduced motion:** skip typing animations, progress-bar easing and blinking when the OS asks for it
- [ ] **P2 · Keyboard only:** every menu, tab and split action reachable without a mouse; visible focus

## 8. Screen model (character grid)

Today the terminal is a list of log lines plus one input line. Real terminals are a grid of cells the program can address. Most "full-screen" features depend on it.

- [ ] **P2 · Character-grid screen.** Rows × columns of cells with a cursor, sized from the pane (`COLUMNS`/`LINES`, resize events). Output is interpreted as before, plus cursor movement and erase sequences. *(VT100/xterm)*
- [ ] **P2 · Alternate screen** (`\x1b[?1049h/l`) so full-screen programs restore the scrollback when they exit. *(vim, less, htop)*
- [ ] **P2 · Scroll regions** (`\x1b[top;bottom r`) so a program can pin lines at the top or bottom while the middle scrolls. *(apt's progress bar)*
- [ ] **P2 · irssi-style COMMS layout:** topic bar on top, chat scrolling in the middle, status bar at the bottom (`[17:44] [operative] [#ops] [Act: 2] [mission 2/3]`), input line last. Built entirely from escape sequences by the client, with no special terminal API. *(irssi, weechat)*
- [ ] **P3 · Raw mode** (`setRawMode`) so programs receive every keypress, including arrows and Esc. *(termios ICANON/ECHO)*
- [ ] **P3 · `less`, `man`, `top`, a small `vi`** as plain programs on top of the grid. `man` renders from the completion spec.

Interim option if the status bar is wanted before the grid exists: `ctx.setStatus(text | null)`, a single fixed line under the output, owned by the pane (like tmux's status line). Remove it once scroll regions land.

## 9. Architecture

The long-term direction from the layered architecture proposal: mirror real Unix layers, with React only rendering.

- [ ] **P2 · Kernel filesystem:** the kernel owns the tree; programs use syscall-style `fs` calls (`readFile`, `writeFile`, `readdir`, `stat`, …) with errno-style errors
- [ ] **P2 · Process interface:** stdin, stdout, stderr streams and exit codes for every program (section 3 builds on it)
- [ ] **P3 · PTY layer:** keys become bytes, line discipline (echo, canonical vs raw, Ctrl-C as SIGINT) moves out of the view
- [ ] **P3 · External programs:** third-party JS programs in Web Workers; WASI imports so CLI tools compiled to WebAssembly run against the virtual filesystem; attaching the emulator to a real PTY over WebSocket

## 10. Library credibility

- [ ] **P1 · README with a live example**, install instructions, the props table and a short "how it works" (layers diagram)
- [ ] **P2 · Publish to npm** as `@zavjs/react-terminal`, with types and an ESM build
- [ ] **P2 · Changelog** and semantic versioning
- [ ] **P3 · Playground page** with editable props and example programs

---

## Demo: the heist site

### OS top bar (P1)

A full-width bar at the top of the page, outside the terminal window, styled as the target machine's desktop menu bar. It belongs to the fiction (the operative is on someone's computer), so it gives recruiters a way out without any in-game "skip" message. It lives in the demo app, not in the library.

- [ ] Left: a menu named after you: **Henri Zavareze ▾** with *About*, *Resume (PDF)*, *Email* (shown as text with a copy button)
- [ ] Menus: **Projects ▾** (react-terminal, Pixel Avatar Animator, the heist itself), **Writing ▾** (latest posts, then "All posts"), **Links ▾** (GitHub, LinkedIn)
- [ ] A **Heist ▾** menu: *Watch replay*, *Restart mission*, *How it was built*
- [ ] Right: the clock in the visitor's time zone, plus a status icon that turns green when the mission is complete
- [ ] Phone: the bar collapses to the name and a single menu button. The first screen offers *Watch the heist* plus the links, and keeps *Play* for desktop.
- [ ] Keyboard and screen-reader friendly: real `<nav>` with buttons and links, not part of the terminal output

### Watch mode (P1)

Needed by the phone version of the top bar, and the main reason `run()` exists.

- [ ] One click plays the whole mission in about 25 seconds using `run()`: `ls`, `cat mission.txt`, `transfer resume.md GH0ST`, ending on the links menu
- [ ] Any key or click hands control back to the visitor mid-replay

### Sharing and reach (P1)

- [ ] **Link previews:** Open Graph and Twitter card tags with a preview image (a screenshot of the split COMMS and shell), so the URL shows a good card on LinkedIn and Slack
- [ ] **Plain HTML fallback:** a crawlable, screen-reader-friendly resume behind the terminal (or at `/resume`), for SEO, accessibility and visitors without JavaScript

### Measurement (P2)

- [ ] **Privacy-friendly analytics** (Plausible or similar, no cookies): visits, mission started, mission completed, top-bar link clicks, Watch mode plays. The only way to know whether the game helps or gets in the way.

### Content (P2)

- [ ] Build the game's filesystem from the site's own content at build time: `~/projects/`, `~/writing/`, and `resume.md` from the real resume, so there is one source of truth
- [ ] Keep `resume.md` in sync with LinkedIn (titles, dates, metrics) whenever either changes
