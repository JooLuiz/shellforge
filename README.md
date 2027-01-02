# ShellForge

ShellForge helps you build, run, and schedule custom Windows PowerShell automation beyond basic shell commands.

**Documentation site:** [shellforge.app.br](https://shellforge.app.br/) — run locally with `npm run page:dev` (see [`page/README.md`](page/README.md)).

## 1. How to Create New Commands in Windows

First of all, it is important to explain how to create new commands in Windows. To do this, you will need to add some things to your `$PROFILE` file.

### 1.1 Accessing the Profile

To access `$PROFILE`, just open your PowerShell and run the following command:

```powershell
notepad $PROFILE
```

> **_TIP:_** if you prefer, open `$PROFILE` in another app like VSCode or Sublime.

### 1.2 Adding Commands

This file loads every time you open the terminal in Windows, so everything you put in it becomes the "default terminal settings."

Thus, there are two ways (that I know) to create new commands in our terminal, and both involve modifying our `$PROFILE` file.

#### 1.2.1 Adding Aliases

The first is by adding new aliases to `$PROFILE`. You can do this with the following command:

```powershell
New-Alias -Name my-command -Value Path\To\My\Command.bat
```

Now, what is happening here?

| Action    | Definition                                                                                                                                                                                                     |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New-Alias | Creates aliases that associate commands with specific files, [click here for more information](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/new-alias?view=powershell-7.4) |
| -Name     | Defines the name of the command to be executed in PowerShell; in this example, it would be "my-command"                                                                                                        |
| -Value    | Defines which file will be called when the command is executed                                                                                                                                                 |

#### 1.2.2 Creating Functions

The other way you can create new commands is by adding functions to `$PROFILE`, for example:

```powershell
Function my-custom-command {
    param (
        [string[]]$ExtraArgs
    )
    $loginCommand = "my-command"
    $loginCommand += " --my-parameter=my-value"
    echo $ExtraArgs
    foreach ($arg in $ExtraArgs) {
        echo $arg
        if ($arg.StartsWith("--")) {
            $loginCommand += " $arg"
        } elseif ($arg.StartsWith("-")) {
            $loginCommand += " $arg"
        } else {
            $loginCommand += " '$arg'"
        }
    }
    Invoke-Expression $loginCommand
}
```

In this case, we are creating a function called `my-custom-command`, which calls the previously defined command `my-command`, passing specific parameters.

## 2 Installation

### Desktop app (recommended)

Download the latest Windows installer from [GitHub Releases](https://github.com/JooLuiz/shellforge/releases/latest) or use the download button on [shellforge.app.br](https://shellforge.app.br/).

### From source

Once you clone this repository, run the following command to install the app dependencies:

```shell
npm install
```

To build the desktop installer locally:

```shell
npm run ui:dist
```

## 3. Available Commands

### 3.1 action-runner

#### 3.1.1 Specifications

The `action-runner` command executes one action flow from `actionRunner`, which can include browser automation, API requests, and shell commands. It accepts the following parameters:

| Long Parameter       | Short Parameter | Required | Description                                         |
| -------------------- | --------------- | -------- | --------------------------------------------------- |
| --action             | -a              | YES      | Indicates the action the action-runner will perform |
| --verbose            | -v              | NO       | Indicates whether to display logs during execution  |
| --arg.\<name\>=value | —               | NO       | Passes a custom argument into the action's context  |

**Custom arguments** let you pass values from the CLI into any action. For example:

```powershell
action-runner --action=perform-api-request "--arg.message=Hello from CLI"
```

Inside the action, `{{context.message}}` resolves to `"Hello from CLI"` (after a `getArguments` step maps it).

#### 3.1.2 Configuration

Before using the `action-runner` command, you need to configure the desired actions. To do this, you need to create the `config.json` file in the `./config/` directory. There is an example of how this config should look in the same folder (`config-example.json`).

Each action under `actionRunner` uses a `steps` array. Legacy flat login fields (`url`, `usernameInput`, `passwordInput`, etc.) are still supported by `normalizeSteps` for older configs, but new actions should use `steps`.

**Multi-step login (`steps` array)** — use when you need clicks, waits, or a custom order (e.g. click "Next" after username):

```json
{
  "actionRunner": {
    "multi-step-login": {
      "steps": [
        { "action": "navigate", "url": "https://example.com/login" },
        { "action": "type", "selector": "#username", "value": "your-username" },
        {
          "action": "click",
          "selector": "#nextBtn",
          "waitForSelector": "#password"
        },
        { "action": "type", "selector": "#password", "value": "your-password" },
        { "action": "click", "selector": "#loginbtn" }
      ]
    }
  }
}
```

Optional action-level browser setting:

```json
{
  "actionRunner": {
    "clockify-calendar": {
      "browserProfile": "clockify",
      "steps": [{ "action": "navigate", "url": "https://app.clockify.me/calendar" }]
    }
  }
}
```

`browserProfile` configures a profile key for that action. At runtime, it is always resolved to `{PROJECT_FOLDER}/.shellforge-browser-profiles/<browserProfile>` and passed to Puppeteer as `userDataDir`, so cookies and storage persist across runs. This is recommended for login-heavy apps (e.g. Clockify) that rotate session state.

Supported step `action` values:

| action            | required fields                                                | optional fields                                                                                                            |
| ----------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `navigate`        | `url`                                                          | —                                                                                                                          |
| `type`            | `selector`, `value`                                            | `delay`, `waitForLoading`, `timeout`                                                                                       |
| `click`           | `selector`                                                     | `waitForNavigation`, `waitForUrl`, `waitForSelector`, `waitForLoading`, `timeout` (ms, default 30000), `jsClick`, `iframe` |
| `wait`            | `ms` (non-negative number)                                     | —                                                                                                                          |
| `waitForPageState`| at least one of `selector`, `urlContains`, or `waitForLoading: true` | `timeout`                                                                                                            |
| `setWebStorage`   | at least one of `localStorage`, `sessionStorage`, or `cookies` | —                                                                                                                          |
| `closeBrowser`    | —                                                              | —                                                                                                                          |
| `forEachElement`  | `selector`, `steps`                                            | `textContentSelector`, `excludeTextPatterns`, `clickSelector`, `skipIfPositionMatch`                                       |
| `forEach`         | `steps` and exactly one of `list` or `count`                   | `as`, `continueOnError`, `storeFailuresAs`                                                                                 |
| `while`           | `steps`, and `left` + `operator` or `condition`                | `right`, `flags` (as in `ifElse`), `maxIterations` (default 1000), `as`                                                    |
| `break`           | —                                                              | —                                                                                                                          |
| `continue`        | —                                                              | —                                                                                                                          |
| `apiRequest`      | `url`                                                          | `method`, `params`, `headers`, `auth`, `body`, `timeout`, `ignoreHttpErrors`, `storeAs`, `secret`, `secretPaths`, `paginate`, `form`, `saveTo`, `saveToDir`, `fileName`, `wsl`, `wslDistro` |
| `setVariable`     | `source`, `storeAs`                                            | `secret`                                                                                                                   |
| `shell`           | `command` or `commands`                                        | `cwd`, `shell`, `shellArgs`, `env`, `forwardEnvToWsl`, `timeout`, `ignoreExitCode`, `maxBuffer`, `storeAs`, `outputFormat`, `secret`, `liveOutput` |
| `readFile`        | `path`, `storeAs`                                              | `format`, `encoding`, `optional`, `secret`, `wsl`, `wslDistro`, `timeout`                                                  |
| `writeFile`       | `path`, `content`                                              | `backupIfExists`, `append`, `storeAs`, `wsl`, `wslDistro`, `timeout`                                                       |
| `listPaths`       | `path`, `storeAs`                                              | `pattern`, `type`, `recursive`, `maxDepth`, `contains`, `caseSensitive`, `optional`, `wsl`, `wslDistro`, `timeout`         |
| `copyPath`        | `from`, `to`                                                   | `exclude`, `overwrite`, `storeAs`, `wsl`, `wslDistro`, `timeout`                                                           |
| `deletePath`      | `path` (full path)                                             | `recursive`, `optional`, `storeAs`, `wsl`, `wslDistro`, `timeout`                                                          |
| `createDir`       | `path`                                                         | `storeAs`, `wsl`, `wslDistro`, `timeout`                                                                                   |
| `transform`       | `expression`, `storeAs`                                        | `timeoutMs` (1–10000, default 1000), `secret`                                                                              |
| `getArguments`    | —                                                              | `required`, `optional`, `defaults`                                                                                         |
| `invokeAction`    | `name`                                                         | `args`, `continueOnError`, `storeAs`                                                                                       |
| `tryCatch`        | `try`                                                          | `catch`, `finally`                                                                                                         |
| `fail`            | —                                                              | `message`                                                                                                                  |
| `log`             | `message`                                                      | `level`                                                                                                                    |
| `ifElse`          | `then`, and `left` + `operator` or `condition`                 | `right` (required unless `operator` is `exists`, `fileExists` or `dirExists`), `flags` (`matches` only), `else`             |

`forEachElement` sub-steps support all browser actions plus an explicit non-browser allowlist: `wait`, `apiRequest` and `log`.

`shell`, `apiRequest`, `readFile`, `writeFile`, `listPaths`, `copyPath`, `deletePath`, `createDir`, `invokeAction`, `navigate`, `click`, `type`, `waitForPageState` and `setWebStorage` also accept `retry` (see below).

**Retrying a step.** Add `retry` to run a step again when it fails, waiting between attempts (the way a script loops until a file is unlocked or a service is up):

```json
{ "action": "apiRequest", "url": "https://api.example.com/items", "storeAs": "items",
  "retry": { "times": 3, "delayMs": 1000, "backoff": "exponential", "maxDelayMs": 5000 } }
```

| field        | meaning                                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| `times`      | Required. Retries **after** the first attempt, 1–100: `"times": 2` means up to 3 attempts in total.        |
| `delayMs`    | Wait before each retry, 0–3600000 ms (default 1000).                                                      |
| `backoff`    | `fixed` (default): `delayMs` every time. `linear`: `delayMs` × retry number (1s, 2s, 3s). `exponential`: doubles each time (1s, 2s, 4s). |
| `maxDelayMs` | Only with `linear` or `exponential`: no single wait is longer than this (at least `delayMs`, at most 3600000). |

- A retry happens only when the step fails (throws an error). A `shell` step with `ignoreExitCode: true` or an `apiRequest` with `ignoreHttpErrors: true` does not fail on the exit code or HTTP status, so those are not retried. For `apiRequest`, timeouts and network errors still are; a `shell` step with `ignoreExitCode: true` never fails, timeouts included. Likewise, `readFile` with `optional: true` does not fail when the file is missing, so it is not retried for that (a file that can't be parsed or read still is); to wait for a file to appear, leave `optional` off.
- Errors that retrying can't fix fail at once, without retries or waiting: a missing variable (templates in the step are filled in once, before the first attempt, and also inside a child action), `invokeAction` with an unknown action name, past the call depth limit, or whose child action has invalid steps, a `shell` program that doesn't exist (detected only when `shellArgs` is not set; with `shellArgs` the command goes through the system shell, so a missing program fails like a non-zero exit code), and a `shell` command or `env` that can't be passed to the process (an empty env name or a NUL character). A `shell` step whose `cwd` doesn't exist fails with `working directory not found` and is retried, since a network drive may come back. `retry` itself must be written as plain numbers and text (no templates).
- `type` with `retry` clears the field before typing on every attempt, so a retried attempt doesn't type the value twice.
- Each failed attempt prints a warning, also without `-v`, e.g. `[WARN] - [Action Runner] - [my-action] Step 2 (apiRequest) attempt 1/4 failed: <error>. Retrying in 1000ms` (secrets masked).
- When every attempt fails, the step fails with the last error plus `(failed after N attempts)`. `tryCatch` (`{{context.errorMessage}}`) and `forEach` with `continueOnError` see only that final error.
- On `invokeAction`, each attempt runs the child action again from the start. `retry` can't be combined with `continueOnError: true` there, since the failure would be ignored and never retried.
- `retry` also works on the `forEachElement` sub-steps listed above.

**Paginating an API.** Add `paginate` to an `apiRequest` to request every page and join the items, instead of looping in a script:

```json
{ "action": "apiRequest", "url": "https://your-site.atlassian.net/rest/api/3/search/jql",
  "params": { "jql": "assignee = currentUser()", "maxResults": 50, "fields": "key,summary,status" },
  "auth": { "type": "basic", "username": "{{env.JIRA_EMAIL}}", "password": "{{env.JIRA_TOKEN}}" },
  "storeAs": "search",
  "paginate": { "tokenPath": "nextPageToken", "tokenParam": "nextPageToken", "itemsPath": "issues", "stopPath": "isLast" } }
```

```json
{ "action": "apiRequest", "url": "https://api.github.com/repos/owner/repo/issues", "params": { "per_page": 100 },
  "storeAs": "issues", "paginate": { "type": "link" } }
```

| field        | meaning                                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| `type`       | `token` (default): read the next page's token from each response and send it back. `link`: follow the `Link` header's `rel="next"` URL (GitHub style). |
| `tokenPath`  | `token` only, required. Dot path of the next token in the response body, e.g. `nextPageToken` or `meta.next`. |
| `tokenParam` | `token` only, required. The name the token is sent back as.                                               |
| `tokenIn`    | `token` only. `query` (default): set as a query parameter. `body`: set as a field of the JSON `body` (needs a method with a body and an object `body`, e.g. Jira's `POST /search/jql`). |
| `itemsPath`  | Dot path of the list to collect from each page, e.g. `issues`. Leave it out when the body is the list itself. |
| `stopPath`   | Stop when this response body value is `true`, e.g. `isLast`.                                              |
| `maxPages`   | Safety limit, 1–1000 (default 100).                                                                       |
| `onMaxPages` | What happens when `maxPages` is reached and more pages exist: `fail` (default) fails the step; `stop` prints a warning and keeps the items collected so far. |

- `storeAs` holds `{ status, headers, body, items, pageCount, stopReason }`: `items` joins every page's list; `status`, `headers` and `body` come from the last page fetched. `stopReason` is `noNextPage`, `lastPage` (`stopPath` was true), `emptyPage`, `maxPages` or `httpError`.
- `paginate` can't be used with method `HEAD` (it returns no body).
- Pagination stops when there is no next token or link, `stopPath` is `true`, a page has no items, or `maxPages` is reached.
- An HTTP error fails the step, as usual. With `ignoreHttpErrors: true` it stops the pagination instead and keeps the items collected so far (`stopReason: "httpError"`, `status`/`body` of the error page).
- A page that isn't JSON, a missing or non-list `itemsPath`, or a next token or link that was already requested fails the step (a token you already send in `params` or `body` counts as requested). JSON media types ending in `+json` (e.g. `application/vnd.api+json`) are parsed when paginating. In `link` mode, a next link on another origin (scheme, host and port) than the first request, or the origin it was redirected to, fails the step, so your auth headers are never sent to another host; relative links are resolved against the URL the page was finally served from.
- `headers`, `auth` and `body` are sent on every page, and so are `params` in `token` mode (in `link` mode the next URL is used as-is, since it already carries them). `timeout` applies to each page. `secret` and `secretPaths` apply to every page's body. With `retry`, a failed page starts the whole pagination again from the first page; errors that would repeat on every attempt (`maxPages` with `onMaxPages: "fail"`, a next link on another origin, a repeated token or link, a bad token or items list) fail at once without retries. `paginate` must be written as plain text and numbers (no templates).

**Sending form data.** Use `form` instead of `body` for endpoints that expect `application/x-www-form-urlencoded`, such as an OAuth token refresh:

```json
{ "action": "apiRequest", "method": "POST", "url": "https://oauth2.googleapis.com/token",
  "form": { "client_id": "{{env.GOOGLE_CLIENT_ID}}", "client_secret": "{{env.GOOGLE_CLIENT_SECRET}}",
            "refresh_token": "{{env.GOOGLE_REFRESH_TOKEN}}", "grant_type": "refresh_token" },
  "storeAs": "auth", "secret": true, "secretPaths": ["access_token"] }
```

- Values can be text, numbers, `true`/`false` or a list (the field is sent once per entry), and support templates. `form` can also be one placeholder, e.g. `"form": "{{context.oauthForm}}"`, holding an object built in an earlier step; its fields are checked when the step runs.
- The `Content-Type` header is set to `application/x-www-form-urlencoded`. If `headers` sets a `Content-Type`, it must be that type (parameters such as `; charset=UTF-8` are fine); any other type fails the step, when the config loads or, for a templated header, when the step runs.
- `form` can't be used with `body`, and needs a method that sends a body (not `GET`, `HEAD` or `OPTIONS`). An empty `form` (`{}`) is ignored.
- With `paginate`, the form is sent on every page; send the token in the query (`tokenIn: "query"`, the default), since `tokenIn: "body"` needs a JSON `body`.

**Downloading files.** Use `saveTo` (a full file path) to stream the response body to a file instead of storing it in context. When the file name comes from data (for example an attachment name returned by an API), use `saveToDir` + `fileName` instead, so the name can't point outside the folder:

```json
{ "action": "forEach", "list": "{{context.ticket.body.fields.attachment}}", "as": "att", "steps": [
  { "action": "apiRequest", "url": "{{context.att.content}}",
    "auth": { "type": "basic", "username": "{{env.JIRA_EMAIL}}", "password": "{{env.JIRA_TOKEN}}" },
    "saveToDir": "C:/work/{{context.ticketKey}}/attachments", "fileName": "{{context.att.filename}}",
    "retry": { "times": 2 } } ] }
```

- The body is written to a temporary `.part` file in the same folder and renamed when complete, so a failed or timed-out download never leaves a half-written file (an existing file keeps its old content). Parent folders are created, and an existing file is overwritten.
- `fileName` must be a name only: no folders, no `\ / : * ? " < > |` or control characters, no trailing dot or space, and not a Windows device name (`CON`, `NUL`, `CONIN$`, `COM1`, `COM¹`, ..., also with an extension). An unsafe name fails the step before the request is sent, and is not retried. A name without templates is checked when the config loads.
- `storeAs` holds `{ status, headers, body, path, bytes, saved }`: after a save, `body` is `null`, `saved` is `true` and `bytes` is the file size. An HTTP error fails the step and writes nothing; with `ignoreHttpErrors: true`, `saved` is `false` and `body` holds the error response.
- Use exactly one of `saveTo` or `saveToDir` + `fileName`. They can't be used with `paginate` or `HEAD`. `timeout` covers the whole download. `secret`/`secretPaths` don't apply to the saved file; they mask the error body that is stored (with `ignoreHttpErrors`) or reported when nothing is saved.
- A file error is reported as `[Action Runner] apiRequest saveTo: can't write "<path>": <error>`. Errors that would repeat on every attempt (`ENOTDIR`, `EISDIR`, `ENAMETOOLONG`, `EEXIST`, `EINVAL`, e.g. a folder in the path that is a file) are not retried; permission and lock errors (`EACCES`, `EPERM`, `EBUSY`) and network errors still are.

**`setWebStorage`** injects data into the browser's web storage or cookies. This is useful for pre-authenticating sessions that require complex login flows (e.g. OTP codes). Values that are objects or arrays are automatically `JSON.stringify`-ed before being stored. Cookies use Puppeteer's native `page.setCookie()` format.

Example:

```json
{
  "action": "setWebStorage",
  "localStorage": {
    "token": "your-jwt-token",
    "user": { "id": "123", "name": "john" }
  }
}
```

> **_NOTE:_** `setWebStorage` must be used **after** a `navigate` step to the target domain, since localStorage/sessionStorage is bound to the page origin. To apply the injected session, add another `navigate` step after `setWebStorage` to reload the page.
>
> **_NOTE:_** for apps that frequently invalidate or rotate auth state, prefer `browserProfile` over hardcoded token injection in `setWebStorage`. With a persistent profile, you log in once manually and reuse the same browser session on later runs.

**`closeBrowser`** gracefully closes the browser instance. Typically used as the last step in an action.

**`apiRequest`** calls HTTP endpoints directly. You can persist response data into runtime context with `storeAs`, then reuse it in later steps. The stored value is always an object with three keys: `status` (HTTP status code), `headers` (response headers), and `body` (parsed JSON or raw text); `paginate` adds `items`, `pageCount` and `stopReason`, and `saveTo`/`saveToDir` add `path`, `bytes` and `saved`. For example, `{{context.apiResponse.body.id}}` reads the `id` field from the response body, and `{{context.apiResponse.status}}` reads the status code.

**`wait`** is a generic delay that pauses the action for `ms` milliseconds. It has no browser dependency, so it can be used safely between non-browser steps (for example, to rate-limit between `apiRequest`s inside a `forEach`, or to give a backgrounded `shell` process time to start before probing it). It is also allowed inside `forEachElement` sub-steps.

```json
{
  "action": "forEach",
  "list": "{{context.userIds}}",
  "steps": [
    { "action": "apiRequest", "url": "https://api.example.com/users/{{context.item}}", "storeAs": "user" },
    { "action": "wait", "ms": 500 }
  ]
}
```

**`waitForPageState`** is the browser-only counterpart: polls the page until a `selector` becomes visible, the URL contains a substring, or all loading overlays finish. Use `timeout` (defaults to 30000 ms) to bound the wait. This step requires a browser, so prefer plain `wait` for non-browser pauses.

**`setVariable`** stores a resolved value into context. Useful to assign short names such as the first task id, or to materialize an environment variable into a friendlier key.

**`forEach`** iterates over a `list` (array, interpolation-friendly) or repeats a fixed `count` of times, running `steps` each iteration. When `list` is provided, sub-steps can read the current entry via `{{context.item}}`. The current iteration index is always available as `{{context.index}}`. Outer values of `item` and `index` are restored after the loop, so nested `forEach` blocks are safe. Sub-steps may be any registered action.

Set `as` to name the loop variables: with `"as": "ticket"`, sub-steps read `{{context.ticket}}` and `{{context.ticketIndex}}` instead of `item` and `index` (which are left untouched). Use it in nested loops so the inner loop can still read the outer entry. `as` must be a plain name (letters, digits and `_`, not starting with a digit). With `count`, only `<as>Index` is set.

```json
{ "action": "forEach", "list": "{{context.tickets}}", "as": "ticket", "steps": [
  { "action": "forEach", "list": "{{context.ticket.comments}}", "steps": [
    { "action": "shell", "command": "Write-Output '{{context.ticket.key}}: {{context.item.id}}'" }
  ] }
] }
```

Set `continueOnError: true` to keep going when an iteration fails (the way a batch script counts failed tickets and moves on). Each failure is logged and recorded as `{ index, item, error }` (`item` only with `list`; `error` has secrets masked). When the loop ends, the step fails if any iteration failed, with a message listing them:

```text
[Action Runner] forEach: 1 of 3 iteration(s) failed:
- iteration 2 (ABC-12): [Action Runner] fail: ABC-12 has no workspace
```

So the action exits with code 1, as a script ending in `exit 1` would. Set `storeFailuresAs` (requires `continueOnError: true`) to also store the failure list in context (`[]` when none failed, and also when the loop fails before it starts, e.g. `list` is not an array). It can't be this loop's own item/index names (`item`/`index`, or `<as>`/`<as>Index`). To finish successfully anyway, or to report the failures, wrap the loop in `tryCatch` and read `{{context.errorMessage}}` or the stored list in `catch`. A failing nested loop counts as one failure of the outer loop. `continueOnError` must be `true` or `false`.

```json
{ "action": "forEach", "list": "{{context.ticketKeys}}", "as": "ticket", "continueOnError": true, "storeFailuresAs": "failures", "steps": [
  { "action": "ifElse", "left": "{{context.workspaces.parsed}}", "operator": "contains", "right": "{{context.ticket}}",
    "then": [{ "action": "invokeAction", "name": "review-ticket", "args": { "ticket": "{{context.ticket}}" } }],
    "else": [{ "action": "fail", "message": "{{context.ticket}} has no workspace" }] }
] }
```

**`fail`** stops the action with an error: `[Action Runner] fail: <message>` (default message `Action stopped by fail step`). `message` supports interpolation; a placeholder that is the whole message and holds a number or object is shown as text (objects as JSON). Like any failing step it is caught by `tryCatch` (as `{{context.errorMessage}}`), and inside a `forEach` with `continueOnError` it marks only the current iteration as failed. Use it with `ifElse` to stop on a condition.

**`log`** prints `message` with the current action name: `[INFO] - [Action Runner] - [my-action] Found 3 issue(s)`. `level` is `debug`, `info` (default), `warn` or `error`. Unlike the runner's own step logs, `info`, `warn` and `error` print without `-v` (`warn` and `error` go to stderr, `info` and `debug` to stdout); `debug` prints only with `-v`. `message` supports interpolation; a placeholder that is the whole message and holds a number or object is shown as text (objects as JSON). Secrets are masked as in every other log. Inside a child action called with `invokeAction` the child's name is shown. `error` only prints: it does not stop the action (use `fail` for that). `level` must be one of the four values (not a template). Templates in `message` are filled in even when a `debug` line is hidden, so a missing variable fails the step without `-v` too; use a default, e.g. `{{context.ticket ?? '-'}}`. `log` can also be used inside `forEachElement`.

```json
{ "action": "log", "level": "warn", "message": "{{context.ticket}} has no workspace, skipping" }
```

**`shell`** executes shell commands (PowerShell by default) and can store command output in context. When `storeAs` is set, the stored value has the shape `{ stdout, stderr, exitCode }`, plus `parsed` when `outputFormat` is set (see below). On success `exitCode` is `0`; when `ignoreExitCode: true` is set and the command fails, `exitCode` reflects the non-zero exit code returned by the process. A failure with no exit code (timeout, signal, `maxBuffer`, a start error or invalid input) is stored as `1`, and its reason is logged.

Use `env` to pass environment variables to the command instead of pasting values into the command text. Values support interpolation. With `forwardEnvToWsl: true`, the `env` keys are also added to `WSLENV`, so commands started with `wsl` receive them:

```json
{
  "action": "shell",
  "env": { "JIRA_EMAIL": "me@example.com", "JIRA_TOKEN": "{{env.JIRA_TOKEN}}" },
  "forwardEnvToWsl": true,
  "commands": ["wsl -e bash /mnt/c/scripts/run.sh"]
}
```

Set `liveOutput: true` to print each line of stdout and stderr while the command runs (as `shell stdout: ...` / `shell stderr: ...`), useful for long commands such as agent runs with `timeout: 0`. These lines are printed even without `-v`, with secrets masked, and the stdout/stderr block that `-v` prints at the end is skipped for that step. Output is printed by line, and a carriage return also ends a line, so each progress update prints as its own line. Text without a line break shows up when the command ends, or in pieces of about 65,536 characters. A piece is never cut inside a registered secret: output can be held until about twice that has arrived, while a secret may still be coming in, and a piece can be longer to keep a secret whole. While a registered secret is longer than 65,536 characters, such text is printed whole when its line ends. When the command is stopped (by `timeout`, `maxBuffer` or a signal), its unfinished last line isn't printed live (it is still in the stored result); with `-v` it is printed once the command ends, as `shell stdout (unfinished line, not printed live): ...`. Secrets are masked line by line, so a line of a multi-line secret shorter than 8 characters isn't masked. The stored result, `maxBuffer`, `timeout`, `ignoreExitCode` and failure messages are the same as without it. `liveOutput` can't be combined with `secret: true`, since stdout is masked only once the command ends. The app's **Run Now** window shows these lines as they arrive.

```json
{ "action": "shell", "command": "agent --run task.md", "timeout": 0, "liveOutput": true }
```

Set `outputFormat` (together with `storeAs`, which it requires) to turn stdout into data that later steps can use directly. The stored result keeps `stdout`, `stderr` and `exitCode`, and gains a `parsed` field: `json` parses stdout as JSON, `lines` gives an array of non-empty, trimmed lines (CRLF-safe), and `text` gives stdout as-is. Invalid JSON fails the step; with `ignoreExitCode: true` and a failing command, a parse error is logged as a warning and `parsed` is left out. With `secret: true`, each parsed value is masked too.

```json
[
  { "action": "shell", "command": "Get-ChildItem C:\\reports -Name", "outputFormat": "lines", "storeAs": "reports" },
  { "action": "forEach", "list": "{{context.reports.parsed}}", "steps": [
    { "action": "shell", "command": "Write-Output 'report: {{context.item}}'" }
  ] }
]
```

**`readFile`** reads a file into context. `format` is `text` (default), `json` (parsed value) or `lines` (array of non-empty, trimmed lines). A UTF-8 BOM is removed. Prefer absolute paths: relative paths resolve from the working directory, which depends on how the action is started (UI, terminal, scheduled task). A missing file fails the step, unless `optional: true` is set, in which case `null` is stored; other read errors (access denied, a directory, a locked file) always fail. `encoding` must be a Node.js encoding such as `utf8` (default), `utf16le` or `latin1`. Use `secret: true` to mask the content in later logs; the content itself is never logged.

```json
{ "action": "readFile", "path": "C:\\data\\tickets.json", "format": "json", "storeAs": "tickets" }
```

**`writeFile`** writes `content` to `path` (objects and arrays as indented JSON), creating missing folders. `backupIfExists: true` renames an existing file with a timestamp first; `storeAs` stores the file path. With `append: true` the content is added to the end of the file (created if missing) instead of replacing it. No newline is added, so end the content with `\n` for line-based logs. `append` can't be combined with `backupIfExists`.

```json
{ "action": "writeFile", "path": "C:\\jira\\{{context.ticket}}\\STATUS.md", "content": "- {{context.stage}}\n", "append": true }
```

**Path steps** (`listPaths`, `copyPath`, `deletePath`, `createDir`) replace `mkdir`, `find`, `cp`/`rsync --exclude` and `rm -rf` in scripts. They work on Windows paths and on WSL paths (`/home/...` with `"wsl": true`, see **WSL paths** below). Path fields support interpolation; prefer absolute paths (relative paths resolve from the working directory). All four accept `retry`, which helps with files locked by another program; errors about the path's shape (a file where a folder is expected, copying a folder into itself) fail at once.

- **`createDir`** creates `path` and any missing parent folders. An existing folder is fine. `storeAs` stores the folder path.
- **`deletePath`** deletes a file, a folder or a link. `path` must be a full path with a drive letter or a share (`C:\...`, `\\server\share\...`) or a WSL path; `\tmp` (and `/tmp` without `wsl: true`) are refused because Windows would put them on the current drive. A folder with contents needs `recursive: true`; without it the step fails and nothing is deleted. A missing path fails the step unless `optional: true` (then it is skipped). A link or junction is removed as a link: the folder it points to is never touched. Drive and share roots (`C:\`, `\\server\share`, `\\?\UNC\server\share`), your home folder and the folders above it (e.g. `C:\Users`), and the Windows, Program Files and ProgramData folders are always refused; folders inside them (e.g. a cache under your home folder) are allowed. Short names (`C:\PROGRA~1`) and junctions in the path are resolved before this check, and admin shares (`\\host\C$\Windows`, `\\?\UNC\host\C$\...`, any host) and `\\?\C:\` paths are checked as their drive path. `storeAs` stores `{ path, deleted, type }` (`type` is `file`, `dir`, `link`, or `null` when nothing was there).
- **`copyPath`** copies the file or folder at `from` to the exact path `to` (like `cp -a from/. to/`: a folder's contents go into `to`, creating it and its parents). `exclude` lists names or patterns to skip at any depth (e.g. `["node_modules", "*.log"]`; names only, matched case-insensitively). Existing files are replaced unless `overwrite: false`, which fails the step when `to` already exists. Timestamps are kept, and links and junctions are copied as links to the same target (their contents are not copied); a real file or folder in the destination is never replaced by a link. A folder copy is not atomic: if it fails halfway, the files copied so far stay; for that reason `overwrite: false` can't be combined with `retry`. On Windows, creating a file symlink or a relative folder symlink needs Developer Mode or admin rights; a permission error when creating one (no Developer Mode, or a folder that isn't writable) fails the step at once (not retried) with a hint to fix it or add the link's name to `exclude`. Junctions don't need Developer Mode. `storeAs` stores the destination path.
- **`listPaths`** lists the entries of the folder `path` whose name matches `pattern` (`*` any characters, `?` one character; default `*`; case-insensitive unless `caseSensitive: true`) and stores them in `storeAs` as a list of `{ path, name, type, relativePath }` (`path` is the absolute path, `type` is `file` or `dir`), sorted by `relativePath`. `type` limits the result to `file` or `dir` (default `any`). `recursive: true` also lists subfolders, up to `maxDepth` levels (1–100; 1 = only the folder's own entries); links and junctions are listed but not walked into, and subfolders that can't be read are skipped. `contains` keeps only folders that directly contain that exact name, e.g. `".git"` to find repositories (`.` and `..` are refused: every folder has them; `*` and `?` are refused too, also when the value comes from a template). A missing folder fails the step unless `optional: true` (then `[]` is stored).

```json
[
  { "action": "listPaths", "path": "C:\\jira\\{{context.ticket}}\\attachments", "pattern": "*plan*.md", "type": "file", "optional": true, "storeAs": "plans" },
  { "action": "ifElse", "left": "{{context.plans.0.path}}", "operator": "exists",
    "then": [{ "action": "copyPath", "from": "{{context.plans.0.path}}", "to": "C:\\jira\\{{context.ticket}}\\IMPLEMENTATION_PLAN.md" }] },
  { "action": "listPaths", "path": "C:\\Users\\me\\.cursor", "pattern": "statsig-cache.json*.tmp", "type": "file", "storeAs": "tempFiles" },
  { "action": "forEach", "list": "{{context.tempFiles}}", "as": "tempFile",
    "steps": [{ "action": "deletePath", "path": "{{context.tempFile.path}}", "optional": true }] }
]
```

**WSL paths.** On Windows, the path steps, `readFile`, `writeFile`, `apiRequest` `saveTo`/`saveToDir` and `ifElse` `fileExists`/`dirExists` also accept WSL paths. Each step then runs inside WSL (through `wsl.exe`), so Linux files keep their permissions and links and nothing goes through the slow `\\wsl.localhost` file share.

- WSL is opt-in. Set `"wsl": true` on the step: a path starting with a single `/` (e.g. `/home/me/repos`) is then a WSL path in your default distro. Setting `wslDistro` (e.g. `"Ubuntu"`) also opts in and picks the distro. Without either, `/foo` keeps its Windows meaning (`C:\foo`, the root of the current drive).
- `\\wsl.localhost\<distro>\...` and `\\wsl$\<distro>\...` paths are always WSL paths in that distro (`wslDistro`, if set, must match). This is the only form `ifElse` `fileExists`/`dirExists` treats as WSL, since `ifElse` has no `wsl` option.
- Results (`storeAs`, `listPaths` entries, logs) use the form you wrote.
- With `wsl: true`, `/mnt/<drive>/...` paths are Windows paths (`/mnt/c/x` is `C:\x`) and get the Windows rules. Other Windows paths (`C:\...`, relative paths) are an error on an opted-in step, and `"wsl": false` with a `wslDistro` is an error too.
- Write full paths: `~` and `$HOME` are not expanded.
- `timeout` (milliseconds) on the path steps, `readFile` and `writeFile` stops the step when WSL takes longer (for example when `wsl.exe` is stuck starting); the step then fails, and is retried if it has `retry`. On `apiRequest`, `timeout` limits the request and, separately, the move of the saved file into WSL. Without `timeout` there is no limit. It has no effect on Windows paths.
- `copyPath` copies only within one place: Windows to Windows, or within one WSL distro. Copying between Windows and WSL fails. Inside WSL a folder is copied with `tar` (`exclude` names still match case-insensitively; links are kept as links).
- `deletePath` refuses `/`, top-level folders (`/home`, `/usr`, ...), `/home/<name>`, `/mnt/<name>`, your WSL home folder and the folders above it, after resolving links. A path that really lives on a Windows drive (through a link to `/mnt/c/...`) is refused too: delete it with its Windows path.
- `listPaths` `contains` does not look inside linked folders.
- Each WSL step starts `wsl.exe`, which takes about half a second to a second even when WSL is running. A missing `wsl.exe` or an unknown distro fails at once, without retries.
- Before 1.3.0, `\\wsl.localhost\...` paths were read and written through the Windows file share; they now run inside WSL.

```json
[
  { "action": "listPaths", "wsl": true, "path": "/home/me/templates", "contains": ".git", "type": "dir", "storeAs": "repos" },
  { "action": "forEach", "list": "{{context.repos}}", "as": "repo",
    "steps": [{ "action": "copyPath", "wsl": true, "from": "{{context.repo.path}}", "to": "/home/me/workspaces/{{context.ticket}}/{{context.repo.name}}", "exclude": ["node_modules"], "timeout": 600000 }] },
  { "action": "deletePath", "wsl": true, "path": "/home/me/.npm/_cacache", "recursive": true, "optional": true }
]
```

**`transform`** evaluates one JavaScript expression and stores its result. Use it to count, map, filter, combine or reshape data from earlier steps. The expression reads `context`, a copy of the action context (changing it does not affect other steps), and the standard JavaScript built-ins (`JSON`, `Math`, `Date`, `Intl`, `encodeURIComponent`, ...). It has no access to `process`, `require`, `env`, files or the network; to use an env value, store it with `setVariable` first. For several statements, use an arrow function that you call immediately: `(() => { const open = ...; return open.length; })()`. A single trailing `;` is allowed. The expression is **not** interpolated: write `context.issues`, not `{{context.issues}}` (templates in the expression are rejected). It must finish within `timeoutMs` (default 1000 ms) and must not be async. The result is stored as JSON data: dates become ISO strings, `NaN` and `Infinity` become `null` and `undefined` fields are dropped; returning `undefined`, a function, a Promise, a `Map` or a `Set` fails the step (convert them to an array or object). Syntax errors are reported when the config is validated. The result is never logged, only its shape (for example `array(12)`). A value computed from a secret (for example part of a token) is not masked automatically; set `secret: true` to mask the result. The expression runs in an isolated Node.js `vm` context, which keeps mistakes away from the runner but is not a security boundary: treat expressions like the rest of your config.

```json
[
  { "action": "transform", "expression": "context.tickets.length", "storeAs": "ticketCount" },
  { "action": "transform", "expression": "context.tickets.filter((t) => t.status !== 'Done').map((t) => t.key)", "storeAs": "openKeys" },
  { "action": "transform", "expression": "context.openKeys.filter((key) => !context.handledKeys.includes(key))", "storeAs": "newKeys" },
  { "action": "transform", "expression": "'project = APP AND key in (' + context.newKeys.join(',') + ')'", "storeAs": "jql" },
  { "action": "transform", "expression": "encodeURIComponent(context.jql)", "storeAs": "encodedJql" }
]
```

**Secrets in logs:** values resolved from `{{env.*}}` are replaced with `***` in action-runner logs, error messages and `{{context.errorMessage}}`. By default every `{{env.*}}` value is masked; set `secretEnv` on the action to mask only the listed names (names are case-insensitive on Windows, so `SF_TOKEN` also covers `{{env.sf_token}}`). Child actions called with `invokeAction` mask the parent's names plus their own `secretEnv` names; a child without `secretEnv` masks every env value, as it does when run on its own (a child can never turn off mask-all mode). To mask values produced during the run, set `secret: true` on `shell` (stdout, and each `parsed` value), `apiRequest` (string and number values in the response body), `setVariable` (source), `readFile` (file content) or `transform` (result). On `apiRequest`, add `secretPaths` (dot paths inside the response body, e.g. `access_token`, `data.refresh_token`, `items.0.token`) to mask only those fields instead of every value: a listed value shorter than 4 characters isn't masked (8 for each value inside a listed object), paths not found are skipped, and a non-JSON body is still masked whole. `secretPaths` requires `secret: true`. Masking replaces every occurrence of the text, so short values need a minimum length to avoid hiding ordinary log text: values you mark explicitly (a whole value stored with `secret: true`, or a name listed in `secretEnv`) need 4+ characters; values masked implicitly (env values masked by the default, fields inside a secret response or object, and single lines of a multi-line value) need 8+ characters. To mask a short value, list it in `secretEnv` or store it on its own with `setVariable` and `secret: true`. A failed shell step reports the exit code, timeout, signal or spawn error plus stderr, never the command line.

```json
{
  "secretEnv": ["JIRA_TOKEN"],
  "steps": [
    { "action": "apiRequest", "url": "https://auth.example.com/token", "storeAs": "auth", "secret": true, "secretPaths": ["access_token", "refresh_token"] }
  ]
}
```

In the UI editor, `secretEnv` lives in **Action settings** (next to the browser profile): click the **Settings** button in the editor toolbar to show them in the right-hand panel; click a step or the button again to go back. The button shows a short summary and a `!` marker when a setting is invalid. In the settings, keep **Mask all env values** ticked for the default, or untick it and list the names to mask. Env names used in the action's steps are offered as quick-add suggestions.

**`getArguments`** validates and maps CLI arguments (passed via `--arg.<name>=<value>`) or parent-action arguments (via `invokeAction`) into the runtime context. Use `required` to list mandatory arguments (throws if missing), `optional` to list arguments that are mapped only when present, and `defaults` to provide fallback values for missing ones.

**`invokeAction`** calls another action defined in `actionRunner` config by name. The child action runs with an isolated context seeded from `args`. Use `storeAs` to copy the child's final context back into the parent. `continueOnError: true` prevents child failures from aborting the parent action (it must be `true` or `false`). Recursion is capped at 5 levels. In the UI editor, an action cannot invoke itself outside an `ifElse` block; place guarded self-calls inside `then` or `else` (for example, retry loops with a counter).

Example of a composable action:

```json
{
  "actionRunner": {
    "perform-api-request": {
      "steps": [
        { "action": "getArguments", "required": ["message"] },
        {
          "action": "apiRequest",
          "method": "POST",
          "url": "https://api.example.com/v1/notify",
          "params": {
            "userId": "{{env.GENERIC_USER_ID}}",
            "message": "{{context.message}}",
            "apiKey": "{{env.GENERIC_API_KEY}}"
          },
          "ignoreHttpErrors": true
        }
      ]
    },
    "my-workflow": {
      "steps": [
        { "action": "shell", "command": "echo 'doing work'" },
        {
          "action": "invokeAction",
          "name": "perform-api-request",
          "args": { "message": "workflow completed" },
          "continueOnError": true
        }
      ]
    }
  }
}
```

**`ifElse`** evaluates a condition at runtime and runs either the `then` or `else` step array. The `else` array is optional. A single condition uses `left`, `operator` and `right`:

| Operator | True when | `right` |
| --- | --- | --- |
| `eq`, `neq`, `gt`, `gte`, `lt`, `lte` | The comparison holds. When both values parse as finite numbers they are compared as numbers, otherwise as strings. | required |
| `exists` | `left` is defined and not empty. A whole-field placeholder with no value counts as not existing (the step does not fail). | — |
| `contains` | `left` is a list with an item equal to `right`, or text that contains `right`. List items compare as numbers when both sides are numbers or numeric text, otherwise as text (`null` and booleans never equal `0` or `1`). | required |
| `in` | `right` is a list with an item equal to `left` (a list in the JSON or a `{{context.*}}` list), or text that contains `left`. List items compare as in `contains`. | required |
| `matches` | `left` matches the JavaScript regex in `right`. Optional `flags`: `i`, `m`, `s`, `u`. | required |
| `fileExists`, `dirExists` | `left` is the path of an existing file / folder. Relative paths resolve from the runner's working directory. A whole-field placeholder with no value, or a path that can't be read (no access, invalid path), counts as not existing. | — |

In the UI editor, `left` must be a single `{{context.*}}`, `{{env.*}}` or `{{date.*}}` placeholder, except for `fileExists` and `dirExists`, where it is a path that can contain placeholders.

To combine conditions, use `condition` instead of `left`/`operator`/`right`. Each node is `{ "and": [...] }`, `{ "or": [...] }`, `{ "not": {...} }` or a single condition. `and` stops at the first false condition and `or` at the first true one, so later conditions are not resolved (a missing variable there does not fail the step).

```json
{
  "action": "ifElse",
  "condition": {
    "and": [
      { "left": "C:\\workspaces\\{{context.ticket}}", "operator": "dirExists" },
      { "not": { "left": "{{context.fileName}}", "operator": "matches", "right": "plan", "flags": "i" } }
    ]
  },
  "then": [{ "action": "shell", "command": "echo workspace ready" }]
}
```

Example:

```json
{
  "action": "ifElse",
  "left": "{{context.retries}}",
  "operator": "lt",
  "right": "3",
  "then": [
    {
      "action": "invokeAction",
      "name": "retryWorkflow",
      "args": { "retries": "{{context.retries}}" }
    }
  ],
  "else": [
    { "action": "shell", "command": "echo max retries reached" }
  ]
}
```

**`while`** repeats its `steps` while a condition holds. It takes the same condition fields and operators as `ifElse` (`left`/`operator`/`right`/`flags`, or `condition` with `and`/`or`/`not`). The condition is checked before every iteration, so steps inside the loop can change the result, and a condition that is false at the start runs no iteration. During the loop `{{context.index}}` holds the 0-based iteration (or `{{context.<as>Index}}` when `as` is set); it is set before each check, so the condition can read it, and the previous value is restored when the loop ends. `maxIterations` (a positive integer, default 1000) caps the loop: if the condition is still true after that many iterations, the step fails with `while: maxIterations (N) reached`. There is no delay between iterations, so add a `wait` step when polling.

**`break`** leaves the innermost `while` or `forEach`, and execution continues after that loop. **`continue`** ends the current iteration; in a `while` the condition is checked again and the skipped iteration still counts toward `maxIterations`. Both have no fields and must be inside a `while` or `forEach` of the same action (also inside `ifElse` or `tryCatch` within the loop, but not inside `forEachElement`); the config is rejected otherwise. In nested loops they affect only the innermost loop. In a `tryCatch` they skip `catch`, leave `errorMessage` unset and still run `finally`. They are never retried and never counted as failures by `forEach` `continueOnError`. A `break`/`continue` that escapes an `invokeAction` child becomes a normal error in the parent.

```json
{
  "action": "while",
  "left": "{{context.status}}",
  "operator": "neq",
  "right": "done",
  "maxIterations": 30,
  "steps": [
    { "action": "apiRequest", "url": "https://api.example.com/v1/jobs/{{context.jobId}}", "storeAs": "job" },
    { "action": "setVariable", "source": "{{context.job.body.status}}", "storeAs": "status" },
    {
      "action": "ifElse",
      "left": "{{context.status}}",
      "operator": "eq",
      "right": "failed",
      "then": [{ "action": "break" }]
    },
    { "action": "wait", "ms": 2000 }
  ]
}
```

**`tryCatch`** wraps steps in try/catch/finally semantics. If any step in `try` throws, the error message is stored in `context.errorMessage` and the `catch` steps run. `finally` steps always run regardless of success or failure. If no `catch` is defined, the error re-throws to the parent flow.

Example:

```json
{
  "action": "tryCatch",
  "try": [
    { "action": "shell", "command": "some-risky-command" },
    {
      "action": "invokeAction",
      "name": "perform-api-request",
      "args": { "message": "task completed successfully" }
    }
  ],
  "catch": [
    {
      "action": "invokeAction",
      "name": "perform-api-request",
      "args": { "message": "task failed, error: {{context.errorMessage}}" }
    }
  ]
}
```

### Dynamic placeholders

All string fields in steps support interpolation:

- `{{context.some.path}}` reads values produced by earlier steps.
- `{{env.VARIABLE_NAME}}` reads environment variables from your machine.
- `{{date.*}}` inserts the current date or time (see **Date values** below).

A placeholder whose value is missing (`undefined` or `null`) fails the step. Add `??` and a default to use instead: `{{context.name ?? 'guest'}}`, `{{env.PORT ?? 8080}}`. The default is one literal: a quoted string (`'text'` or `"text"`), a number, `true`, `false` or `[]`. It is used only when the value is missing, not when it is `""`, `0` or `false`. When the placeholder is the whole field, the default keeps its type (`{{context.retries ?? 3}}` is the number `3`); inside a longer string it is inserted as text. An invalid default is reported when the config is validated, and so is a quoted default containing `{` or `}` (e.g. `{{context.x ?? '{}'}}`), which can't be used. A default is not registered as a secret (only a real env value is). Useful cases: `"list": "{{context.items ?? []}}"` runs a `forEach` zero times when `items` was never set (a `list` default must be `[]`), and `"left": "{{context.ticket ?? ''}}"` with `contains` or `matches` makes `ifElse` take the `else` branch instead of failing (`exists`, `fileExists` and `dirExists` already treat a missing value as false).

**Date values:** `{{date.*}}` takes one of these keys:

| Placeholder | Value | Example |
| --- | --- | --- |
| `{{date.now}}` | UTC date and time (ISO 8601) | `2026-12-20T14:03:05.123Z` |
| `{{date.localNow}}` | Local date and time with the UTC offset | `2026-12-20T11:03:05.123-03:00` |
| `{{date.today}}` | Local date | `2026-12-20` |
| `{{date.time}}` | Local time | `11:03:05` |
| `{{date.timestamp}}` | Milliseconds since 1970-01-01 UTC | `1797775385123` |

Local values use the time zone of the machine running the action (the `TZ` environment variable overrides it). The clock is read once per step, so every `{{date.*}}` in one step (and every condition of one `ifElse`) shows the same moment, and a step retried with `retry` keeps the value of its first attempt (for `invokeAction`, that covers its `args`; the child action's steps read the clock again on each attempt); the next step reads the clock again. `{{date.timestamp}}` is a number when it is the whole field and text inside a longer string. An unknown key (e.g. `{{date.week}}`) and a `??` default (a date always has a value) are reported when the config is validated. Date values are not secrets and can't be used as a `forEach` `list`. For date math (week or month ranges, other formats), use `Date` in a `transform` step, e.g. `"expression": "new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)"`. Example: `{ "action": "writeFile", "path": "C:\\work\\STATUS.md", "content": "- {{date.localNow}} planned\n", "append": true }`.

Example:

```json
{
  "action": "apiRequest",
  "url": "{{API_URL}}",
  "params": {
    "firstParam": "paramFirst"
  },
  "auth": {
    "type": "basic",
    "username": "email@example.com",
    "password": "{{env.PASSKEY}}"
  },
  "storeAs": "apiResponse"
}
```

The context variable `apiResponse` will have the shape `{ status, headers, body }`. Access nested fields like `{{context.apiResponse.body.someField}}`.

```json
```

### 3.2 touch

#### 3.2.1 Specifications

The `touch` command creates a new empty file or updates the modification date of an existing file. It works similarly to the `touch` command in Unix.

For example, the command `touch file.txt` creates the file `file.txt` if it does not exist or updates the modification date to the current time if it already exists.

#### 3.2.2 Configuration

Similarly to the previous command and as mentioned in section 1.2 of this README, you need to configure the command in `$PROFILE`. Once the profile is open, the command looks like this:

```powershell
New-Alias -Name touch -Value Path\To\Your\Cloned\Repo\touch\touch.bat
```

### 3.3 reinitialize

#### 3.2.1 Specifications

The `reinitialize` command reinitializes your powershell, loading any new changes done in your `$PROFILE` without you needing to close the terminal.

#### 3.2.2 Configuration

Similarly to the previous command and as mentioned in section 1.2 of this README, you need to configure the command in `$PROFILE`. Once the profile is open, the command looks like this:

```powershell
New-Alias -Name reinitialize -Value Path\To\Your\Cloned\Repo\commands\reinitialize\reinitialize.bat
```

### 3.4 Pre-defined command catalog

ShellForge ships **20 pre-defined commands**. Enable them in the desktop UI (`Pre-defined Commands` tab) or by adding aliases to your managed `$PROFILE` block.

All new commands default to **disabled** until you toggle them on in the UI.

| Category | Command | Description |
| --- | --- | --- |
| Core | `action-runner` | Runs custom action flows from `config/config.json` |
| Shell lifecycle | `reinitialize` | Reloads the current PowerShell profile |
| Shell lifecycle | `reload-env` | Refreshes `PATH` in the current session |
| Shell lifecycle | `profile` | Opens `$PROFILE` in your preferred editor |
| Unix parity | `touch` | Creates a file or updates its modification time |
| Unix parity | `which` | Prints the resolved path of a command |
| Unix parity | `mkdirp` | Creates nested directories |
| Unix parity | `open` | Opens files, folders, or URLs |
| Unix parity | `pbcopy` | Copies stdin or file contents to clipboard |
| Unix parity | `pbpaste` | Prints clipboard contents to stdout |
| Unix parity | `realpath` | Resolves a canonical absolute path |
| Unix parity | `uuid` | Generates a UUID (`-n` omits trailing newline) |
| Unix parity | `head` | Prints the first lines of a file (`-n` optional) |
| Unix parity | `tail` | Prints the last lines of a file (`-n` optional) |
| Unix parity | `watch` | Re-runs a command every N seconds (`-n` optional) |
| Unix parity | `git-root` | Finds the Git repository root (`--cd` changes directory) |
| Windows utilities | `kill-port` | Stops the process listening on a TCP port (`-f` optional) |
| Windows utilities | `as-admin` | Runs a command elevated |
| Windows utilities | `hidden` | Runs a command in a hidden window |

Implementation details:

- Each command lives in `<command-key>/<command-key>.bat`.
- New commands delegate to PowerShell scripts and share helpers from [`command-lib/ShellForge.CommandLib.ps1`](command-lib/ShellForge.CommandLib.ps1).
- ShellForge does not ship `sleep`; use PowerShell's built-in `sleep` alias or `Start-Sleep`.
- Canonical metadata and display order (Action Runner first) live in [`ui/src/shared/predefinedCommandsRegistry.ts`](ui/src/shared/predefinedCommandsRegistry.ts).

### 3.5 Scheduled Tasks

#### 3.5.1 Specifications

The `scheduled-tasks/` folder contains an example PowerShell script that creates a Windows Scheduled Task to run any custom command on a recurring schedule. It uses `Register-ScheduledTask` to create a task with configurable weekly triggers. The task loads your `$PROFILE` before executing so that custom functions and aliases are available.

You can find the example at `scheduled-tasks/setup-scheduled-task.example.ps1`.

#### 3.5.2 Configuration

1. Copy the example file and rename it (e.g. `setup-my-task.ps1`).
2. Open the copy and replace the placeholders:
   - `$TaskName` — set a unique name for your scheduled task.
   - `$triggerTimes` — set the times you want it to trigger (24h format).
   - `$weekdays` — set the days of the week.
   - `{{YOUR_COMMAND_HERE}}` — replace with the command or function you want to run (e.g. a function defined in your `$PROFILE`).

3. Run the script once from an **elevated** (Administrator) PowerShell terminal:

```powershell
.\scheduled-tasks\setup-my-task.ps1
```

To remove a scheduled task:

```powershell
.\scheduled-tasks\setup-my-task.ps1 -Remove
```

You can verify the task was created with:

```powershell
Get-ScheduledTask -TaskName "YourTaskName" | Get-ScheduledTaskInfo
```

> **_NOTE:_** make sure the command you reference is already defined in your `$PROFILE` before running the setup script, since the scheduled task depends on it.

## 4. Desktop UI

The repository now includes a desktop manager under `ui/` to configure:

- pre-defined commands and aliases (20 commands; Action Runner listed first)
- custom actions from `config/config.json` (with `availableOnCLI` toggles, favorites, and aliases)
- scheduled task script files in `scheduled-tasks/`

Desktop UI behavior highlights:

- tab header search filters rows in all tabs (search resets when switching tabs)
- the star next to a custom action's name marks it as a favorite (saved as `ui.customActions.<name>.favorite`); favorites are always listed first, also while searching
- the **Group** field on each custom action sorts it into a collapsible group (saved as `ui.customActions.<name>.group`); groups are listed alphabetically with **Ungrouped** last, and which groups are collapsed is remembered locally, not in `config.json`
- pre-defined commands tab includes category filter chips (`Core`, `Shell lifecycle`, `Unix parity`, `Windows utilities`)
- edit modals auto-save after 10 seconds without field changes and also support manual save
- create modals save only on `Save`
- edit modal save button states are `Save`, `Saving...`, and `Saved`
- scheduled task row toggles execute the related `.ps1` script (`-Remove` is used when toggling off); after turning a task off, the app checks Windows Task Scheduler and reports an error if the task is still registered
- each scheduled task row shows its Windows Task Scheduler state when it won't run: **Not registered**, **Disabled in Task Scheduler**, or **Status unknown** (Task Scheduler couldn't be read; a warning appears above the list and the toggles are locked). **Refresh** reloads the states
- deleting a registered scheduled task asks whether to also remove it from Windows Task Scheduler (checked by default; needs administrator rights). Deleting only the script leaves the Windows task running
- **Windows tasks without a ShellForge script** lists tasks that a ShellForge setup script registered (in the Task Scheduler root folder, running `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ". '<profile>'; <command>"`) but that no script in `scheduled-tasks/` refers to anymore; they can be removed from Task Scheduler there (administrator rights required)

For setup and development commands, see [`ui/README.md`](ui/README.md).

## 5. Security and privileges

ShellForge is a power-user automation tool. Several features run with your Windows user privileges:

- `as-admin`, `hidden`, and action-runner `shell` steps can execute arbitrary commands.
- `writeFile` steps can create or overwrite files anywhere your account can write.
- `readFile` steps can read any file your account can read and place its content in the action context.
- `copyPath` and `deletePath` steps can replace or delete files and folders your account can write. `deletePath` refuses drive roots, your home folder (and the folders above it) and the main Windows system folders, but anything inside them can be deleted.
- `transform` expressions run in a Node.js `vm` context without access to `process`, files or the network, but `vm` is not a security boundary: only use expressions you trust.
- Custom actions exposed on the CLI through `$PROFILE` aliases run the same way as invoking `action-runner` manually.
- Browser profiles under `.shellforge-browser-profiles/` may store session cookies and site data.

Only enable commands and load action configs you trust. Review shared config files before running them on a machine that holds sensitive data.

See also [`commands/README.md`](commands/README.md).

## License

This project is licensed under the Elastic License 2.0 (ELv2) — see the [LICENSE](LICENSE) file for details.

# Other versions

[Readme in Portuguese (PT-BR)](README.pt-br.md)
