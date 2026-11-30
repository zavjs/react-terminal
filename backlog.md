### User Stories, Functionality documentation

- [x] Get available commands with the `help` command. Information about a specific command can be retrieved with `help <command name>`

- [x] When attempting to input an inexisting command, the user should be let known of such, with a "Unknown command: <command>" message

- [x] The user should be able to create files, one or multiple at once with the following syntax: `touch file.ext` or `touch {fileOne.ext,fileTwo.ext,fileThree.ext}`

- [x] The user should be able to create folders, one or multiple at once with the following syntax: `mkdir <folder name>` or `mkdir {folderOne,folderTwo,folderThree}`

- [x] The user should be able to list contents of the current directory with `ls`. Directories are shown with a trailing `/`.

- [x] The user should be able to delete files, one or multiple at once: `rm file.ext`, `rm file1.ext file2.ext`, `rm {fileOne.ext,fileTwo.ext}`

- [x] The user should be able to delete folders recursively: `rm -r <folder>`. Force flag `-f` suppresses not-found errors. Combined: `rm -rf`.

- [x] The user should be able to navigate directories: `cd <folder>`, `cd path/to/folder`, `cd ..`, `cd ../..`, `cd ~` to return to root.

- [x] The user should be able to print command history with `history`

- [x] Terminal output should support ANSI color codes so commands (injected or built-in) can emit colored text

- [x] Tab completion — stage 1: command names, file/dir paths in last token
- [ ] Tab completion — stage 2: context-aware completion
  - [ ] `cd` completes only directories, not files
  - [ ] Flag completion (`grep -` → `-i`, `-n`, `-r`, `-v`, …)
  - [ ] `cat`/`rm` skip directory-only suggestions
- [ ] Tab completion — stage 3: UX polish
  - [ ] Cycle through matches on repeated Tab press
  - [ ] Print all matches when >1 (like real bash)
  - [ ] Tilde expansion (`~/`) in path completion

### Programs, tabs, services

- [x] Programs API — foreground loop, `ProgramCtx`, abort via `signal`
- [x] Program-controlled prompt, echo and completer (`setPrompt`, `setEcho`, `setCompleter`)
- [x] Per-program input history and key isolation
- [x] `onInterrupt` trap and first-program exit policy
- [x] Headless background services + `shell:command` bus events
- [x] Tab title control and unread indicator (`setTitle`)
- [x] `ProgramCtx.exit()` to close the owning tab
- [x] Split view — two tabs visible side-by-side (drag-and-drop + `initialLayout`)
- [ ] `run()` / scripting API so an outer page can type into the terminal

### Shell semantics

- [ ] Pipes (`cat notes.txt | grep todo`)
- [ ] `&&` and `||` operators
- [ ] Command substitution (`$(…)`)

### grep — extended flags (nice to have)

- [ ] `grep -l` — print only filenames of matching files, not lines
- [ ] `grep -c` — print count of matching lines per file
- [ ] `grep -A <n>` — print n lines of context after match
- [ ] `grep -B <n>` — print n lines of context before match
- [ ] `grep -C <n>` — print n lines before and after match
- [ ] `grep -w` — match whole words only
- [ ] `grep -x` — match whole lines only
- [ ] `grep -m <n>` — stop after n matches
- [ ] `grep -o` — print only the matching part of line
- [ ] `grep --include=<glob>` — only search files matching glob (e.g. `*.ts`)
- [ ] `grep --exclude=<glob>` — skip files matching glob
- [ ] `grep -e <pattern>` — multiple patterns (`grep -e foo -e bar file`)
- [ ] `grep -F` — treat pattern as fixed string, not regex
