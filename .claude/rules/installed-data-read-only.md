# Installed ShellForge Data Is Read-Only

The installed app's data folder is the user's live setup. Use it only as reference.

- Protected path: `%APPDATA%\ShellForge\shellforge-data` and everything under it (`config/`, `scripts/`, `scheduled-tasks/`, `.shellforge-browser-profiles/`, `SHELLFORGE_RUNTIME_VERSION`). In WSL it is `/mnt/c/Users/<user>/AppData/Roaming/ShellForge/shellforge-data`.
- Allowed: reading, listing, and searching files there for reference.
- Forbidden: writing, editing, deleting, moving, renaming, or creating anything there. This covers every tool: Edit/Write, shell redirects, `cp`/`mv`/`rm`, scripts, and app code paths.
- Never use it for tests or runs:
  - Do not run `action-runner`, the Electron UI, tests, or scripts in a way that resolves to that folder.
  - `utils/getConfig.js` `resolveUserDataRoot` falls back to the installed AppData folder. That happens when `SHELLFORGE_USER_DATA` is unset and the repo has no `config/config.json`.
  - Before running anything from the repo, set `SHELLFORGE_USER_DATA` to a scratch or test folder, or make sure a repo-local `config/config.json` exists.
- No side effects from its contents:
  - Do not run its scheduled-task setup scripts.
  - Do not register or unregister Windows scheduled tasks.
  - Do not use its browser profiles.
  - Do not execute its actions or scripts.
- Need to experiment? Copy what you need into the repo's gitignored `temp/` folder, or into a scratch directory, and work on the copy.
- If a task seems to require changing that data, stop and ask the user. Do not work around this rule.
