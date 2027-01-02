# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Custom action groups**: a **Group** field on each row of the Custom Actions tab (saved on blur or Enter, Escape reverts; suggests existing groups and reuses their spelling ignoring case) puts the action in a group, saved as `ui.customActions.<name>.group`. With at least one group, the list shows one collapsible section per group (alphabetical, **Ungrouped** last, favorites first inside each), with the action count. Collapsed groups are remembered locally and never change `config.json` or the `$PROFILE`; a search shows every matching group expanded, and creating an action expands **Ungrouped**. A group disappears when its last action leaves it. Existing configs load unchanged.
- **`while`, `break` and `continue` steps**: `while` repeats its steps while an ifElse-style condition (single or combined) holds, checked before every iteration. It exposes `{{context.index}}` (or `{{context.<as>Index}}`) and fails with `while: maxIterations (N) reached` after `maxIterations` (default 1000). `break` / `continue` leave or skip ahead in the innermost `while` / `forEach`; they pass through `ifElse` and `tryCatch` (`finally` runs, `catch` is skipped), are never retried or counted by `continueOnError`, and are rejected outside a loop of the same action. Supported in the editor, flow view, `{{context.*}}` suggestions and docs. Existing configs are unchanged.
- **Linux (run from source)**: custom actions can be created, edited, deleted, run with live output and stopped on Linux (Ubuntu LTS) with `npm run ui:dev`. `shell` steps default to `/bin/bash` (still `powershell.exe` on Windows), and a non-PowerShell shell with `shellArgs` runs as `shell ...shellArgs -c "<command>"` (the command is one argument, so its quoting is kept). New `commands/action-runner/action-runner.sh` launcher (`-a` / `--action`, like `action-runner.bat`). User data defaults to `$XDG_CONFIG_HOME/ShellForge/shellforge-data` (or `~/.config/ShellForge/shellforge-data`); `SHELLFORGE_USER_DATA` still wins. Stop ends the whole process group (SIGTERM, then SIGKILL after 2 s). WSL options are ignored. Predefined Commands, Scheduled Tasks, `$PROFILE` sync, the CLI controls and the WSL fields are hidden on Linux, and their saved values are kept. The editor has a **Shell** field (placeholder: the platform default), and `deletePath` accepts absolute Linux paths (never `/` or your home folder). The action-runner tests also run on Ubuntu in CI. Windows behavior is unchanged.

## [1.3.1] - 2026-12-29

### Added

- `CONTRIBUTING.md` with setup steps, local checks and the pull request rules CI enforces.

## [1.3.0] - 2026-12-22

### Added

- **Custom Actions filter**: **All**, **Available on CLI** and **Not on CLI** buttons next to the search in the Custom Actions tab show only the actions with that CLI availability (an action without UI settings counts as not on the CLI). The filter works together with the search and goes back to **All** when you create an action. With no custom actions at all, the list says **No custom actions yet. Use "New Action" to create one.** instead of the no-match message.
- **Background PowerShell profile sync**: saving in Pre-defined Commands or Custom Actions no longer waits for the `$PROFILE` write. The managed block is written in the background from the latest saved config, and quick saves in a row end in a single write (about 750 ms after the last one). A status indicator shows **Checking profile…**, **Profile synced**, **Profile out of sync**, **Profile sync pending**, **Syncing profile…** or **Profile sync failed**, with a **Sync now** button. When a write fails, a banner explains that the changes are saved in ShellForge but the profile aliases weren't updated, with **Retry**. A pending sync is finished before the app quits.

- **Favorite custom actions**: a star right after each action's name in the Custom Actions tab marks it as a favorite. Favorites are always listed first (alphabetically), followed by the other actions, also while searching. The choice is saved in `config.json` as `ui.customActions.<name>.favorite` and is kept when the action is renamed or its CLI availability or alias changes. Existing configs load unchanged, with no favorites.

- `liveOutput` option on `shell` steps: `true` prints each stdout and stderr line while the command runs (`shell stdout: ...` / `shell stderr: ...`), also without `-v`, with secrets masked, so long commands (e.g. agent runs with `timeout: 0`) no longer show their output only at the end. The stdout/stderr block that `-v` prints at the end is skipped for that step. A carriage return also ends a line, so progress updates print one per line. Text without a line break is printed when the command ends, or in pieces of about 65,536 characters that are never cut inside a registered secret (output can be held until about twice that arrives, and a piece can be longer to keep a secret whole; while a registered secret is longer than that, such text is printed whole when its line ends). When the command is stopped (by `timeout`, `maxBuffer` or a signal), its unfinished last line isn't printed live (with `-v` it is printed once the command ends, as `shell stdout (unfinished line, not printed live): ...`); it stays in the stored result. Live lines are masked one by one, so a line of a multi-line secret shorter than 8 characters isn't masked. The stored result, `maxBuffer`, `timeout`, `ignoreExitCode` and failure messages don't change. It can't be combined with `secret: true` (reported when the config is validated), because stdout is masked only once the command ends. The custom action editor has a **Live output** checkbox. The app's **Run Now** window shows these lines as they arrive.

- **Run Now** shows the action's output live: everything the action runner prints (`log` steps, `liveOutput` lines, warnings and errors) appears in an output panel while the action runs, exactly as printed, with stderr lines in a different color. The panel follows new lines unless you scroll up, and keeps the last 5,000 lines (with a note when earlier lines were dropped). Both stdout and stderr are always shown: before, a successful run dropped stderr and a failed run dropped stdout when stderr had text.
- **Stop** button in the Run Now window: ends the running action and everything it started (Windows `taskkill /T /F`). The run ends as **Action stopped.**, also when a background process the action left behind keeps its output open (the window stops waiting about 2 seconds after the action's process ended). If the action can't be stopped, **Couldn't stop the action. Try again.** appears and Stop can be pressed again.
- **Verbose** checkbox in the Run Now window (off by default): runs the action with `--verbose`, so every step's result is shown too (still masked).

- Scheduled Tasks tab: each row shows its Windows Task Scheduler state when the task won't run: **Not registered**, **Disabled in Task Scheduler** or **Status unknown**. When Task Scheduler can't be read, a warning with the error appears above the list and the toggles are locked (before, every task just showed as off). A **Refresh** button reloads the list.
- Deleting a scheduled task that is registered in Task Scheduler now asks whether to also remove it there (checked by default; needs administrator rights). The script is deleted only after the Windows task is confirmed gone; if removal fails, the script is kept.
- **Windows tasks without a ShellForge script**: the Scheduled Tasks tab lists tasks that a ShellForge setup script registered but that no script in `scheduled-tasks/` refers to anymore (for example, left behind when a script was deleted or renamed). They keep running on their schedule; **Remove from Task Scheduler** unregisters one after a confirmation (administrator rights required). Only tasks in the Task Scheduler root folder that run `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ". '<profile>'; <command>"` are listed, and the app checks the task again before removing it.
- `{{date.*}}` placeholders: `{{date.now}}` (UTC ISO, e.g. `2026-12-20T14:03:05.123Z`), `{{date.localNow}}` (local ISO with the UTC offset, e.g. `2026-12-20T11:03:05.123-03:00`), `{{date.today}}` (local `YYYY-MM-DD`), `{{date.time}}` (local `HH:mm:ss`) and `{{date.timestamp}}` (milliseconds since 1970; a number when it is the whole field). The clock is read once per step, so all date values in a step (and all conditions of one `ifElse`) match and a retried step keeps the value of its first attempt (for `invokeAction`, that covers its `args`; the child action's steps read the clock again on each attempt). Local values use the machine's time zone (`TZ` overrides it). An unknown key or a `??` default on a date placeholder is reported when the config is validated; `transform` expressions reject `{{date.*}}` like other templates (use `Date` there). The custom action editor checks date placeholders too and accepts `{{date.*}}` as the `ifElse` compare value.
- WSL paths in the path steps (`createDir`, `listPaths`, `copyPath`, `deletePath`), `readFile`, `writeFile`, `apiRequest` `saveTo`/`saveToDir` and `ifElse` `fileExists`/`dirExists`. On Windows, a step that opts in with `wsl: true` (or a `wslDistro`) handles paths starting with a single `/` (e.g. `/home/me/repos`) inside WSL through `wsl.exe`, so Linux files keep their permissions and links and nothing goes through the `\\wsl.localhost` file share. `\\wsl.localhost\<distro>\...` / `\\wsl$\<distro>\...` paths always run inside WSL (the only WSL form in `ifElse`, which has no `wsl` option). Without the opt-in, `/foo` still means `C:\foo`. Results and logs use the form you wrote. On an opted-in step, `/mnt/<drive>/...` paths are treated as the Windows path (`/mnt/c/x` is `C:\x`) with the Windows rules. Each WSL step takes about half a second to a second to start `wsl.exe`.
  - `copyPath` copies within one WSL distro with `tar` (`exclude` still matches names case-insensitively at any depth; links are kept as links; timestamps and permissions are kept; names starting with `-` are copied as plain files, never read as `tar` options). Copying between Windows and WSL paths, or between two distros, is refused (at load time for literal paths).
  - `deletePath` refuses `/`, top-level folders, `/home/<name>`, `/mnt/<name>`, the WSL home folder and the folders above it, after resolving links, and anything that really lives on a Windows drive (delete it through its Windows path).
  - `listPaths` returns entries as POSIX paths (or `\\wsl.localhost\...` paths when the folder was written that way, sorted like a Windows listing); only `find`'s own messages are logged as skipped folders; `contains` does not look inside linked folders.
  - A missing `wsl.exe` or an unknown distro fails the step at once, without retries; `ifElse` `fileExists`/`dirExists` fail the step instead of taking the else branch. An `ifElse` WSL check that takes longer than 60 seconds (e.g. `wsl.exe` stuck starting) fails with a retryable timeout error.
  - `apiRequest` downloads to a temporary file first and moves it into WSL once complete; errors name your `saveTo` path, and the temporary file is always removed.
- `wsl` option on those steps (except `ifElse`): `true` makes `/...` paths WSL paths in your default distro; a Windows path on such a step is an error, and so is `wsl: false` with a `wslDistro`.
- `wslDistro` option on those steps (except `ifElse`): opts in to WSL and picks the distro for `/...` paths (default: your default distro). It must be a distro name, can't be used with a Windows path, must match the distro of a `\\wsl.localhost\<distro>\...` path, and on `apiRequest` needs `saveTo` or `saveToDir`.
- `timeout` option (milliseconds) on the path steps, `readFile` and `writeFile`: stops a WSL run that takes longer (e.g. `wsl.exe` stuck starting) with a retryable error. On `apiRequest`, `timeout` also limits the move of a saved file into WSL. No effect on Windows paths.
- Custom action editor: **Run in WSL** on those steps, plus **WSL distro** and **Timeout (ms)** once the step uses WSL; WSL paths are checked in `deletePath` (including `/mnt/<drive>` through a `\\wsl.localhost` path) and `copyPath`.

### Changed

- Project license changed from AGPL-3.0-only to Elastic License 2.0 (ELv2): root `LICENSE` (official ELv2 text, `Copyright (C) 2026 João Luiz de Castro`), root, UI and page `package.json` license fields (`Elastic-2.0`), README license sections and source file headers updated.
- Closing the Run Now window while an action runs now stops the action (before, it kept running in the background and its result could appear in the next Run Now window). Reloading the app window, a crash of the window and quitting the app also stop actions started from Run Now. While an action runs, Escape and a click outside don't close the Run Now window; use ✕ (which stops the action) or **Stop**.
- Run Now result messages: **Action finished successfully.**, **Action failed (exit code N).** or **Action stopped.**; the output is in the output panel instead of the message. Output is decoded as UTF-8 per stream, so a character split across two chunks is no longer garbled.
- `shell` steps now start the command with `spawn` instead of `exec`. Results, the stored `{ stdout, stderr, exitCode }`, decoding, `maxBuffer` (per stream, output cut at the limit), `timeout`, `ignoreExitCode` and failure messages stay the same. The internal error kept with a failure no longer contains the command line.
- Lines of a multi-line secret separated by a bare carriage return (`\r`) are now also masked on their own in logs (lines of 8+ characters), like lines separated by `\n`.
- Scheduled task registration is matched only in the Task Scheduler root folder (where the setup scripts register tasks), ignoring case like Task Scheduler does. A task with the same name in another folder no longer turns the toggle on.
- A task that is disabled inside Task Scheduler still shows its toggle on (it is registered), with a **Disabled in Task Scheduler** label.
- `{{date.<name>}}` in step fields is now a placeholder. Text that used it literally (e.g. a Handlebars template in a request body) is now filled in, or rejected at validation for an unknown key or a `??` default. There is no escape syntax (as with `{{context.*}}`/`{{env.*}}`); to send such text literally, load it with `readFile` or build it in `transform` (e.g. `'{' + '{date.now}}'`).
- On Windows, `\\wsl.localhost\...` and `\\wsl$\...` paths in the steps above now run inside WSL instead of going through the Windows file share.
- `copyPath` `exclude` entries can't contain control characters (e.g. a newline).
- `ifElse` conditions are evaluated one leaf at a time with `await` (needed for WSL path checks); `and`/`or` still stop at the first deciding condition.
- The "managed block missing" profile warning now points only to **Regenerate profile block** (saving a change no longer rewrites the profile right away).

### Fixed

- Quick successive edits to a Custom Actions row (favorite, CLI availability, alias) no longer overwrite each other; row saves are queued and applied in order.

- Turning a scheduled task off now checks that the task really left Task Scheduler. The generated script reports success even when `Unregister-ScheduledTask` fails (for example, without administrator rights), so the toggle used to show off while the task kept running.
- Editing a scheduled task while Task Scheduler can't be read now reports an error and saves nothing, instead of saving the script and silently leaving the registered task with the old settings.
- Task names with non-ASCII characters are read correctly from Task Scheduler (the lookup now uses UTF-8 output).
- One task that Task Scheduler can't read no longer hides the status of every task.
- Renaming a registered task now checks that the old Windows task was removed. If the rename fails, only the old script is kept instead of leaving both scripts, and when the renamed task couldn't be registered, the old task is registered again so it keeps running (the error says whether that worked).
- Creating or renaming a scheduled task onto the name of another task's script is now refused (`A scheduled task script named "..." already exists.`) instead of overwriting that script. A file name that differs only in letter case counts as the same script.
- When a removal worked but Task Scheduler can't be read to confirm it, turning a task off or deleting it no longer reports a failure.
- Deleting a task while Task Scheduler can't be read still offers to remove its Windows task.
- Removing a leftover task matches its name exactly, so names with `[`, `]`, `*` or `?` can't remove a different task.
- PowerShell errors shown in the app no longer include raw CLIXML.
- A missing PowerShell profile folder (e.g. no `Documents\WindowsPowerShell` yet) no longer blocks the profile: it was reported as "cannot write to the profile folder", **Regenerate** was hidden and every save showed **Profile sync failed**. The folder is now created by the first sync, as long as its closest existing parent folder is writable, and **Open folder** opens that parent while the folder doesn't exist.

## [1.2.1] - 2026-12-20

### Fixed

- Windows release build: the bundled Node runtime is now extracted with the system `tar.exe` instead of `Expand-Archive`, which failed on GitHub-hosted runners when Windows PowerShell loaded PowerShell 7's `Archive` module. The build now stops with a clear error if the archive doesn't extract.

## [1.2.0] - 2026-12-19

### Added

- `shell` step `env` option: per-step environment variables (values support interpolation; names can't be empty or contain `=`).
- `shell` step `forwardEnvToWsl` option: adds the `env` keys to `WSLENV` so `wsl` commands receive them (requires `env`).
- Action-level `secretEnv` option: mask only the listed `{{env.*}}` names instead of every env value. Child actions mask the parent's names plus their own; a child without `secretEnv` masks every env value.
- `secret: true` step option on `shell` (stdout), `apiRequest` (string and number values in the response body) and `setVariable` (source): masks values produced during the run.
- `apiRequest` `secretPaths` option (requires `secret: true`): masks only the listed response body paths (e.g. `access_token`, `data.refresh_token`, `items.0.token`) instead of every value, so ordinary fields stay readable in logs. Custom action editor shows it as **Only mask these fields** under **Mask stored value**.
- Custom action editor: **Settings** toolbar button that shows **Action settings** in the right-hand panel (in place of Step Details), holding the browser profile (moved from the toolbar) and a `secretEnv` editor (mask-all toggle, name list, suggestions from `{{env.*}}` used in the steps). The button shows a summary and a `!` marker on invalid settings; selecting a step or clicking the button again goes back.
- Template defaults: `{{context.x ?? 'default'}}` and `{{env.X ?? 'default'}}` use the default (a quoted string, a number, `true`, `false` or `[]`) when the value is `undefined` or `null`, instead of failing the step. A whole-field placeholder keeps the default's type; invalid defaults are reported when the config is validated, as is a quoted default containing `{` or `}` (e.g. `{{context.x ?? '{}'}}`). The custom action editor no longer warns about unknown variables that have a default.
- `forEach` `as` option: names the loop variables (`"as": "ticket"` exposes `{{context.ticket}}` and `{{context.ticketIndex}}` instead of `item`/`index`), so nested loops can read the outer entry. Custom action editor shows it as **Item name** and includes the names in variable suggestions and checks.
- `ifElse` operators `neq`, `contains` (list item or substring), `in` (the reverse of `contains`; `right` may be a JSON list), `matches` (JavaScript regex, optional `flags` `i`/`m`/`s`/`u`), `fileExists` and `dirExists` (`left` is a path).
- `ifElse` `condition` option: combine conditions with `and`, `or` and `not` (nested), used instead of `left`/`operator`/`right`. `and`/`or` stop at the first deciding condition, so later conditions are not resolved. Custom action editor shows a **Condition mode** toggle (**Single condition** / **Combined (JSON)**); invalid trees are reported with the node path (e.g. `condition.and.2`). Switching back to **Single condition** asks first when it would drop rules.
- `shell` step `outputFormat` option (`json`, `lines` or `text`, requires `storeAs`): parses stdout into `storeAs.parsed`, keeping `stdout`, `stderr` and `exitCode` unchanged.
- `readFile` step: reads a file into context as text, parsed JSON or a list of non-empty lines (`format`), with `encoding`, `optional` (store `null` when the file is missing) and `secret`.
- `transform` step: evaluates one sandboxed JavaScript expression over a copy of the context (no `process`, `require`, env, files or network) and stores the result as JSON data (`expression`, `storeAs`, `timeoutMs`, `secret`). The expression is not interpolated. A context that can't be turned into JSON (e.g. a BigInt or a circular value) fails with `[Action Runner] transform: context is not JSON-serializable: ...`.
- `forEach` `continueOnError` option: a failed iteration no longer stops the loop. Each failure is recorded as `{ index, item, error }` (error message with secrets masked) and the step fails at the end with a message listing every failed iteration (secrets masked, also in shortened item labels), so the action still exits with code 1 (wrap it in `tryCatch` to go on). `storeFailuresAs` (requires `continueOnError: true`) also stores the failure list in context (`[]` when none failed or the loop fails before it starts); it can't be the loop's own item/index names. Custom action editor shows them as **Continue on error** and **Store failures as**, and suggests the stored name to later steps.
- `fail` step: stops the action with `[Action Runner] fail: <message>` (`message` is optional and supports interpolation; a whole-field placeholder holding a number or object is shown as text or JSON). It is caught by `tryCatch`, and inside a `forEach` with `continueOnError` it marks only that iteration as failed.
- `log` step: prints `message` (supports interpolation; objects as JSON; secrets masked) with the current action name, e.g. `[INFO] - [Action Runner] - [my-action] Found 3 issue(s)`. `level` is `debug`, `info` (default), `warn` or `error`: `info`, `warn` and `error` print without `-v` (`warn` and `error` to stderr), `debug` only with `-v`. Inside a child action (`invokeAction`) the child's name is shown. `error` does not stop the action (use `fail`). Templates in `message` are resolved even for a hidden `debug` line. Also allowed inside `forEachElement`. Custom action editor shows **Message** and **Level**.
- Step-level `retry` option (`times`, `delayMs`, `backoff`, `maxDelayMs`) on `shell`, `apiRequest`, `readFile`, `writeFile`, `invokeAction`, `navigate`, `click`, `type`, `waitForPageState` and `setWebStorage` (also as `forEachElement` sub-steps): runs a failed step again up to `times` more times (`"times": 2` = up to 3 attempts), waiting `delayMs` (default 1000) with `fixed` (default), `linear` or `exponential` backoff, capped by `maxDelayMs` (linear/exponential only) and at 1 hour. Errors retrying can't fix fail at once without retries: a missing variable (templates are resolved once, also inside a child action), `invokeAction` with an unknown action, past the call depth limit or with invalid child steps, and a missing `shell` program. A retried `invokeAction` that recovers restores `context.failedStage` to its earlier value. `type` with `retry` clears the field before typing. Each failed attempt prints a warning without `-v`; when all fail, the step fails with the last error plus `(failed after N attempts)`. Not allowed with `invokeAction` `continueOnError: true`. Custom action editor shows **Retry on failure** with **Retries (after the first attempt)**, **Delay between attempts (ms)**, **Backoff** and **Max delay (ms)**.
- `apiRequest` `paginate` option: requests every page and joins their items into `storeAs.items` (plus `pageCount` and `stopReason`; `status`, `headers` and `body` come from the last page). `type` `token` (default) reads the next token at `tokenPath` and sends it back as `tokenParam` in the query (`tokenIn: "query"`, default) or the JSON body (`tokenIn: "body"`); `type` `link` follows the `Link` header's `rel="next"` URL (only on the first request's origin or the origin it was redirected to; relative links resolve against the final page URL). `itemsPath` picks the list (omit it when the body is the list), `stopPath` stops when that value is `true`, and pagination also stops on no next page or an empty page. `maxPages` (1–1000, default 100) with `onMaxPages` `fail` (default) or `stop` (warn and keep the items collected so far). With `ignoreHttpErrors: true` an HTTP error stops the pagination and keeps the items collected so far; otherwise it fails the step. A non-JSON page, a missing or non-list `itemsPath` and a repeated token or link (including a starting token from `params`/`body`) fail the step; with `retry`, errors that would repeat on every attempt (a bad `itemsPath` or token, a repeated token or link, `maxPages` fail and a cross-origin link) are not retried, while a non-JSON page, HTTP and network errors still are. `+json` media types are parsed as JSON when paginating. `secret`/`secretPaths` apply to every page. Custom action editor shows **Paginate** with **Pagination type**, **Token path**, **Token parameter**, **Send token in**, **Items path**, **Stop when true**, **Max pages** and **When max pages is reached**. Not allowed with method `HEAD`.
- `apiRequest` `form` option: sends the fields as an `application/x-www-form-urlencoded` body (e.g. an OAuth token refresh). Values can be text, numbers, booleans or lists (the field is sent once per entry) and support templates; `form` can also be one `{{context.*}}`/`{{env.*}}` placeholder holding an object, checked when the step runs. `Content-Type` is set to `application/x-www-form-urlencoded`; a `Content-Type` in `headers` of another type fails the step (at load, or at run time for a templated header). It can't be combined with `body` and needs a method that sends a body; an empty `form` is ignored. With `paginate` the form is sent on every page (`tokenIn: "body"` is rejected with `form`). Custom action editor shows it as **Form fields**.
- `apiRequest` `saveTo` and `saveToDir` + `fileName` options: stream the response body to a file instead of storing it in context (e.g. downloading attachments). `saveTo` is a full path; `saveToDir` + `fileName` is for names that come from data: `fileName` must be a bare name (no folders, `\ / : * ? " < > |`, control characters, trailing dot or space, or Windows device names such as `CON`, `CONIN$`, `COM1` or `COM¹`, also with an extension), checked at load time when it has no templates and before the request otherwise (not retried). The body is written to a short temporary `.part` file in the same folder (so file names up to 255 characters work) and renamed when complete, so a failed or timed-out download leaves no partial file and keeps an existing one; parent folders are created and an existing file is overwritten. `storeAs` adds `path`, `bytes` and `saved` (`body` is `null` after a save). An HTTP error writes nothing; with `ignoreHttpErrors: true`, `saved` is `false` and `body` holds the error response, which `secret`/`secretPaths` mask. File errors are reported as `[Action Runner] apiRequest saveTo: can't write "<path>": <error>`; permanent ones (`ENOTDIR`, `EISDIR`, `ENAMETOOLONG`, `EEXIST`, `EINVAL`) are not retried, while permission, lock and network errors are. Not allowed with `paginate` or `HEAD`. Custom action editor shows **Save response to file**, **Save to folder** and **File name**.
- `writeFile` `append` option: adds the content to the end of the file (created with its folders if missing) instead of replacing it, e.g. a `STATUS.md` log. No newline is added. Can't be combined with `backupIfExists`. Custom action editor shows **Append to file**.
- Path steps for Windows paths (WSL paths are not supported yet), all accepting `retry`; errors about the path's shape (`ENOTDIR`, `EISDIR`, `EEXIST`, a file copied onto a folder, a folder copied into itself) are not retried:
  - `createDir`: creates a folder and its missing parents; an existing folder is fine. `storeAs` stores the path.
  - `deletePath`: deletes a file, folder or link at a full `path` (drive letter or `\\server\share`; `\tmp` is refused). A non-empty folder needs `recursive: true`; a missing path fails unless `optional: true`. Links and junctions are removed as links (the target is never touched). Drive and share roots (also `\\?\UNC\host\share`), the home folder and every folder above it, and the `SystemRoot`, `ProgramFiles`, `ProgramFiles(x86)` and `ProgramData` folders are refused, also through short names (`C:\PROGRA~1`), junctions, admin shares (`\\host\C$\Windows`, `\\?\UNC\host\C$\...` on any host) or `\\?\C:\` paths (at load time for paths without templates, and again when the step runs). `storeAs` stores `{ path, deleted, type }`.
  - `copyPath`: copies a file or folder from `from` to the exact path `to` (parents created, timestamps kept, links and junctions copied as links), skipping entries whose name matches `exclude` (names or `*`/`?` patterns, at any depth, case-insensitive). `overwrite: false` fails when `to` exists; it can't be combined with `retry`, because a folder copy is not atomic. On Windows, file and relative folder symlinks need Developer Mode or admin rights: a permission error when creating one (no Developer Mode, or a folder that isn't writable) fails at once (not retried) with a hint; junctions don't need it and stay retryable. `storeAs` stores the destination path.
  - `listPaths`: lists the entries of a folder whose name matches `pattern` (`*`/`?`, default `*`, case-insensitive unless `caseSensitive: true`) as `{ path, name, type, relativePath }`, sorted by `relativePath`. `type` (`file`, `dir`, `any`), `recursive` with `maxDepth` (1–100; links and junctions are not walked into, unreadable subfolders are skipped), `contains` (keep folders holding that exact name, e.g. `.git`; not `.` or `..`, and no `*`/`?`, also when the value comes from a template) and `optional` (store `[]` for a missing folder).
  - Custom action editor: fields, summaries and checks for the four steps (**Folder**, **Name pattern**, **Type**, **Folder contains**, **Include subfolders**, **Max depth**, **Case-sensitive pattern**, **From**, **To**, **Exclude names**, **Overwrite**, **Delete folder contents**, **Optional**).

### Changed

- `shell` steps whose `cwd` doesn't exist fail with `working directory not found: "<cwd>"` and can be retried (a network drive may come back). A missing `shell` program is still not retried; it is detected only when `shellArgs` is not set.
- `shell` steps whose command or `env` can't be passed to the process (an empty env name or a NUL character) fail at once with `invalid shell input: ...` (not retried); the command and env values are not shown. With `ignoreExitCode`, the reason is logged (masked) and the stored result keeps the full `{ stdout, stderr, exitCode }` shape.
- Custom action editor: apiRequest **Form fields** set by one `{{context.*}}`/`{{env.*}}` placeholder is shown read-only, and **Use fields instead** asks before replacing it.
- Custom action editor: **Action settings** keeps showing a browser profile or env masking list that has a value or an error after the last browser step or `{{env.*}}` is removed, and the **Settings** button shows `!` for it.
- Custom action editor checks now match the runner: empty **Exclude names** entries and shell env names containing `=` are flagged, empty **Form fields** values are accepted, a deletePath path with leading spaces is flagged, `//server/share/...` is accepted, admin-share paths (`\\host\C$\Users\me`) are refused like their drive path and `\\?\UNC\host\share` like a share root, **Paginate** with method `HEAD` is flagged, and `{{context.*}}`/`{{env.*}}` `??` defaults are checked (missing path, invalid default, or a quoted default containing `{` or `}`).
- `invokeAction` `continueOnError` must be `true` or `false`; other values (e.g. the string `"true"`, which was silently treated as false) are now reported when the config is validated.
- Custom action editor: variables a block step stores (forEach `storeFailuresAs`) are no longer suggested inside that block's own sub-steps, only after it.
- `ifElse` `exists`, `fileExists` and `dirExists` return false when their whole-field placeholder has no value, instead of failing the step (`{{context.x ?? ''}}` is no longer needed). Other operators still fail on a missing value. `fileExists`/`dirExists` also return false for a path that can't be read (no access, invalid path).
- Custom action editor: `ifElse` with `fileExists`/`dirExists` accepts any path (placeholders allowed) as the compared value; other operators still require a single `{{context.*}}`/`{{env.*}}` placeholder.
- Custom action editor: step fields in the details panel are separated by spacing and a divider, so each input/button clearly belongs to its field.

### Security

- Values resolved from `{{env.*}}` are masked as `***` in action-runner logs and error messages, including long values, each line of multi-line values, and their JSON-escaped and URL-encoded forms.
- Minimum length for masking: explicit secrets (a whole value stored with `secret: true`, or a name listed in `secretEnv`) need 4+ characters; implicit ones (env values under the mask-all default, fields inside a secret response or object, lines of multi-line values) need 8+, so short values like `3600` or `prod` do not hide ordinary log text.
- `tryCatch` masks secrets in `{{context.errorMessage}}` before later steps can use it.
- Failed `shell` steps no longer print the command line (including `-EncodedCommand` payloads); errors show the exit code, timeout, signal or spawn error, plus stderr.

### Fixed

- `shell` step `env` on Windows overrides existing variables regardless of name casing (e.g. `PATH` vs `Path`) instead of creating duplicates.
- `shell` steps with `ignoreExitCode` now always store a numeric `exitCode` (timeouts and spawn errors store `1`, and the reason is logged).

## [1.1.0] - 2026-06-16

### Changed

- Project license updated to GNU Affero General Public License v3.0 (AGPL-3.0-only); root, UI, and page `package.json` license fields now reflect AGPL.
- Replaced root `LICENSE` with the official AGPLv3 text and `Copyright (C) 2026 João Luiz de Castro`.
- Added license sections to [README.md](README.md) (English) and [README.pt-br.md](README.pt-br.md) (Portuguese).
- Added AGPL copyright headers to ShellForge entry points and core runtime sources (Electron main/preload/renderer, docs site entry, action-runner, utils, and command library).

## [1.0.6] - 2026-06-12

### Fixed

- `action-runner.bat` now runs `cd /d "%~dp0"` before invoking Node, so CLI aliases work from any terminal working directory (matching Run Now spawn behavior).

## [1.0.5] - 2026-06-12

### Fixed

- First packaged app launch sets User `SHELLFORGE_USER_DATA` to `%APPDATA%/ShellForge/shellforge-data/` when not already defined, aligning CLI with the desktop app.
- CLI user-data resolution falls back to the AppData path for packaged installs when the runtime install dir has no config, even before `config.json` exists.

## [1.0.3] - 2026-06-12

### Fixed

- CLI custom actions now resolve user data from `%APPDATA%/ShellForge/shellforge-data/` when `SHELLFORGE_USER_DATA` is not set, fixing profile aliases such as `lancar-horas` on packaged installs.

## [1.0.2] - 2026-06-12

### Fixed

- Packaged app **Run Now** for custom actions failed with "path not found" because action-runner was spawned with user-data as the working directory; spawn now uses the action-runner install directory while config still loads from AppData.
- Hardened `action-runner.bat` to resolve `shellforge-node.cmd` to a fully qualified path before execution (CLI reliability from arbitrary working directories).
- Packaged user-data path now stores config, scheduled tasks, and browser profiles under `%APPDATA%/ShellForge/shellforge-data/` instead of `%APPDATA%/shellforge-ui/`.
- Scheduled Tasks tab now warns and disables ON/OFF toggles when ShellForge is not running as Administrator; toggle/save sync failures due to missing elevation are surfaced instead of failing silently.
- Scheduled task names are restricted to ASCII letters, numbers, spaces, hyphens, and underscores; invalid names show row/modal validation errors, toggles are disabled, and enable failures surface explicit registration errors instead of silently staying off.
- Docs site mobile layout: sticky header with menu drawer, no page-level horizontal scroll, compact content blocks, and js-pretty-icons sun/moon theme toggle.

### Changed

- Electron `appId` and Windows App User Model ID updated to `app.shellforge`.

## [1.0.1] - 2026-06-11

### Fixed

- Adjusting Release Windows action and removing Create Tag and Release action.

## [1.0.0] - 2026-06-11

### Added

- ShellForge desktop manager for custom actions, scheduled tasks, and predefined commands.
- Visual custom action editor with flow graph, scoped block navigation, step details panel, and validation banners.
- Run-action modal with argument inputs inferred from the action schema.
- Scheduled task editor with command builder, trigger-time picker, weekday selection, and search.
- Predefined commands tab with category filters and enable/disable toggles.
- Theme support (light/dark) with persisted preference.
- Application menu (File / View / Help) with keyboard shortcuts for creating custom actions and scheduled tasks.
- Locale support (English and Portuguese) for menu labels, app UI copy, and delete confirmation modals.
- Shared `formatMessage` helper for i18n template interpolation (e.g. `{itemName}` in titles).
- Profile health banner when PowerShell profile setup needs attention.
- Windows NSIS installer build pipeline and GitHub Actions release workflow for desktop builds.
- Restructured action runner with modular step handlers and expanded test coverage.
- Browser automation steps: navigate, click, type, wait for page state, set web storage, for-each element, and close browser.
- Control-flow steps: forEach, if/else, try/catch, and wait.
- Integration steps: API request, shell command, write file, invoke action, set variable, and get arguments.
- Context interpolation for step fields using `{{context.*}}` and `{{env.*}}` templates.
- Shared PowerShell command library for predefined command integration tests.
- New Unix-parity CLI commands: head, tail, watch, which, mkdirp, open, pbcopy, pbpaste, realpath, uuid, and git-root.
- New Windows utility CLI commands: kill-port, as-admin, and hidden.
- New shell lifecycle CLI commands: reload-env and profile.
- Documentation site deploy workflow and test workflows with coverage gates.
- README updates for desktop install, command layout, and the documentation site.
- API Request step support for HEAD and OPTIONS HTTP methods in the editor and runtime.
- ForEach step support for context-backed lists via `{{context.path}}` or `{{env.VAR}}` templates.
- Shared delete confirmation modal for custom actions and scheduled tasks.
- Footer and in-app http(s) links open in the system default browser instead of a new Electron window.
- Expanded UI test suite with coverage gate for renderer and shared modules.
- Dedicated tests for the delete confirmation hook, modal component, and context variable inference edge cases.
- Expanded `scheduledTaskCommand` test coverage included in the UI coverage gate.
- ESLint configuration for root and UI packages.

### Changed

- Moved the legacy action runner into `commands/action-runner/`; profile aliases now point at `commands/{name}/` launchers.
- Split custom action constants into focused modules for easier maintenance.
- Decomposed the action editor into lifecycle, validation, flow graph/scope hooks, and shared editor context.
- Wired application menu "New …" actions to the active tab through AppCommandBridge.
- Reordered API Request method dropdown so common verbs appear first and HEAD/OPTIONS appear last.
- Hid the API Request body field for GET, HEAD, and OPTIONS methods.
- Replaced scheduled task delete `window.confirm` with the in-app confirmation modal.
- Delete confirmation modal resolves copy from i18n via a `variant` prop (`customAction` / `scheduledTask`) instead of hardcoded English strings in each tab.
- Delete confirmation modal uses neutral `button-ghost` styling for Cancel and destructive `button-red` styling for Delete.
- Delete failures surface inside the confirmation modal via an in-modal error banner, wired from tab-level error state.
- Locale push events use the shared `IPC_CHANNELS.localeChanged` constant across main process, preload, and tests.
- UI coverage exclusions narrowed: `scheduledTaskCommand.ts`, `contextVarInference.ts`, and `useDeleteConfirmModal.ts` are no longer excluded from the coverage gate.

### Fixed

- Custom Actions tab import paths for AppCommandBridge and i18n.
- JsonFieldEditor now persists bare interpolation templates (for example `{{context.userIds}}`) when JSON parsing fails.
- ForEach now throws a clear error when an interpolated list is not an array after resolution.
- Delete confirmation modal ignores rapid double-clicks while a delete request is in flight (ref-based synchronous guard in `useDeleteConfirmModal`).

## [0.1.5] - 2024-07-01

### Fixed

- Adjusting invalid characters issue in release tag flow

## [0.1.4] - 2024-07-01

### Fixed

- Adjusting the release tag release notes message

## [0.1.3] - 2024-07-01

### Added

- Updating the github actions to use the latest github recommendations

## [0.1.2] - 2024-07-01

### Added

- Creating a new github action to validate the PR required fields.

## [0.1.1] - 2024-07-01

### Added

- Enhancing github action to include the release notes in the release.

## [0.1.0] - 2024-06-30

### Added

- Implementing a more visual scheduler.

## [0.0.2] - 2024-05-18

### Added

- Implemented command "reinitialize", that reinitializes your powershell.

## [0.0.1] - 2024-05-18

### Added

- Implemented shell command "login", that logs in a site.

- Implemented shell command "touch" to be window's equivalent to Unix's touch command.
