# Contributing to ShellForge

Thanks for helping out. For what ShellForge does and how to use it, see the [README](README.md).

## Prerequisites

- Node.js 22 (the version CI uses) and npm.
- Windows for the app and the UI tests (CI runs them on `windows-latest`). The action-runner tests run on both Windows and Ubuntu; the lint, WSL-script and page checks run on Linux.

## Setup

The repository has three npm packages: the root (CLI and action runner), `ui/` (desktop app) and `page/` (docs site). Install all three, as CI does:

```sh
npm ci
npm ci --prefix ui
npm ci --prefix page
```

`npm install` (with `--prefix ui` / `--prefix page`) is also fine for local work.

## Keep your installed data safe

Never run tests or the app against your installed data folder, `%APPDATA%\ShellForge\shellforge-data`. Set `SHELLFORGE_USER_DATA` to a scratch folder first, or keep a repo-local `config/config.json`:

```powershell
$env:SHELLFORGE_USER_DATA = "$PWD\temp\data"
```

## Local checks before opening a pull request

Run these from the repository root:

```sh
npm run lint
npm test
npm run ui:test
```

`npm run lint` runs `npm run lint --prefix ui`, `npm run lint --prefix page` and `eslint commands command-lib utils`, so all three packages must be installed.

To mirror CI more closely, also run:

```sh
npm run test:coverage
npm run page:lint && npm run page:build
```

## Pull request rules (enforced by CI)

- Pull requests target `main`.
- **Validate PR** workflow: both `CHANGELOG.md` and the root `package.json` must be modified (checked with `git diff --name-only origin/main...HEAD`).
- **Test** workflow: every job must pass.

| Job | Runner | Command |
| --- | --- | --- |
| `lint` | Ubuntu | `npm run lint` |
| `test-action-runner` | Windows, Ubuntu | `npm run test:coverage` |
| `test-wsl-scripts` | Ubuntu | `node --test commands/action-runner/tests/wslPathSteps.integration.test.js commands/action-runner/tests/wslFileSteps.integration.test.js` |
| `test-ui` | Windows | `npm run ui:test` |
| `test-page` | Ubuntu | `npm run page:lint && npm run page:build` |

## Versioning and changelog

- Bump `version` in `package.json` following [Semantic Versioning](https://semver.org/spec/v2.0.0.html): patch for fixes and docs, minor for new features, major for breaking changes.
- Keep the top-level `version` fields in `package-lock.json` in sync, and keep `ui/package.json` and `ui/package-lock.json` in step with the root.
- Describe the change in `CHANGELOG.md` under `## [Unreleased]` or a new `## [x.y.z] - YYYY-MM-DD` section, following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) headings (`Added`, `Changed`, `Fixed`, `Removed`, …).
