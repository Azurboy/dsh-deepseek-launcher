# dsh-deepseek-launcher

English | [简体中文](./README.zh-CN.md)

> A **Codex / Claude Code style** launcher experience for DeepSeek Harness:
> one memorable command, a web UI that tells you about new releases, and fully
> customizable launch settings.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![DeepSeek Harness](https://img.shields.io/badge/DSH-%400.1.0--rc.7-4D6BFE)](https://github.com/deepseek-ai/deepseek-harness)
[![Node](https://img.shields.io/badge/node-%3E%3D22.18-green)](./package.json)

---

## What it does

| Capability | Default | Customization |
| --- | --- | --- |
| Launch command | `deepseek` boots the `web` profile | Command name, bin dir and profile are editable in the web UI or patch |
| Update checks | Watches `@deepseek-ai/dsh` every 6h | Package name, registry and interval are configurable |
| Release details | Current/latest version, publish time, description, repo and release-notes link | — |
| Web settings | Settings → DeepSeek Launcher | Saved changes apply immediately |

---

## Features

### 1. A memorable, customizable launch command

The plugin idempotently installs a marked launcher (default `~/.local/bin/deepseek`):

- prefers a global `dsh`, then the profile's resolved DSH CLI (works offline),
  then falls back to `npx` using DSH's own npm cache — immune to the legacy
  root-owned `~/.npm` EPERM problem
- only overwrites files carrying `# installed by dsh-deepseek-launcher`
- rename it to `ds`, `dsh-web`, or anything valid from the web UI; the old
  plugin-owned command is removed safely

```bash
deepseek                 # boot web
deepseek --port 8080     # web flags pass through
```

### 2. Release notices with real details

The host fetches the npm package metadata, and the browser half renders:

- a fixed top-right status dot (green = latest, yellow = update) with a
  hover card: release details plus one-click update + restart
- a collapsible banner above the composer: `version x is available (current y)`
- a sidebar footer entry that is visible even before a session is open
- details: version, publish time, description, repository, dist-tags and a
  link to the GitHub release notes
- one-click copy of `npm install -g @deepseek-ai/dsh@<version>`
- “check now” and per-version dismissal (a newer release re-enables the banner)

### 3. Full web settings panel

`Settings → DeepSeek Launcher`:

- `launcherName` — executable name
- `binDir` — install dir (must be on `PATH`)
- `launchProfile` — `web` / `headless` / `tui` / custom profile
- `installLauncher` — enable/disable command installation
- `packageName` — npm package to watch
- `registry` — npm registry (empty = automatic fallback)
- `checkIntervalMs` — 1h / 6h / 12h / 24h

---

## Install

### From the npm registry (once published)

```bash
dsh plugin --profile web add dsh-deepseek-launcher
```

### From a local checkout (community-standard link install)

```bash
cd /path/to/dsh-deepseek-launcher
dsh plugin --profile web add .
```

`dsh plugin` records the dependency in the profile's
`package.json` / `pnpm-lock.yaml` and reconciles `dsh.profile.bundles`
automatically. Restart the web profile afterwards.

---

## Configuration

The values below are the first-boot defaults; the web UI persists overrides to
`$DSH_HOME/dsh-deepseek-launcher/settings.json`:

```yaml
- id: deepseek-launcher
  config:
    checkIntervalMs: 21600000      # default 6h
    packageName: '@deepseek-ai/dsh'
    registry: ''                   # npm_config_registry → npmjs → npmmirror
    installLauncher: true
    launcherName: deepseek
    binDir: ''                     # default ~/.local/bin
    launchProfile: web
```

---

## Architecture

```text
┌─────────────────────────────── dsh web profile ───────────────────────────────┐
│                                                                               │
│  cordis.patch.yml  ──>  host: dsh-deepseek-launcher                           │
│     · ensureLauncher()      idempotent command install / update / removal    │
│     · fetchReleaseInfo()    registry check + cached release metadata         │
│     · /api-deepseek-launcher/*                                               │
│                                                                               │
│  browser half (lib/client.js, ModuleLoader factory)                           │
│     · conversation.input.dock   update banner + details                      │
│     · sidebar.footer.action     always-visible update entry                  │
│     · settings.section          customization panel                          │
└───────────────────────────────────────────────────────────────────────────────┘
```

Atomic on-disk state:

- `$DSH_HOME/dsh-deepseek-launcher/settings.json`
- `$DSH_HOME/dsh-deepseek-launcher/update-state.json`

---

## API

| Route | Purpose |
| --- | --- |
| `GET /api-deepseek-launcher/status` | Current status, release details, launcher state |
| `POST /api-deepseek-launcher/refresh` | Force an immediate check |
| `POST /api-deepseek-launcher/dismiss` | Dismiss the current version |
| `POST /api-deepseek-launcher/update-and-restart` | One-click update + restart (requires `{confirm:true}`) |
| `GET /api-deepseek-launcher/settings` | Read current settings |
| `POST /api-deepseek-launcher/settings` | Save settings and apply them live |

---

## Development

```bash
npm run check   # syntax checks
npm test        # node:test unit tests
```

Layout:

```text
cordis.patch.yml    host bundle patch
lib/index.js        host half: launcher + release check + API + settings persistence
lib/client.js       browser half: banner + sidebar + settings section
lib/index.d.ts      types
test/               unit tests
```

---

## Community

See [COMMUNITY.md](./COMMUNITY.md) for the plugin's community roadmap and how
to contribute.

## License

[MIT](./LICENSE)
