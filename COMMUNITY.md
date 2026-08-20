# Community strategy for dsh-deepseek-launcher

This document is both a roadmap for this plugin and a template for anyone who
wants to grow a DeepSeek Harness plugin into a real community project.

---

## 1. Positioning — one sentence

> **“DeepSeek Harness 的 Codex / Claude Code 体验层”**：把难记的
> `npx @deepseek-ai/dsh web` 变成一条 `deepseek`，并在网页里持续告诉用户
> “有新版本了、更新了什么、怎么更新”。

Every successful CLI ecosystem has this plugin:

| Ecosystem | Launcher / updater | Lesson |
| --- | --- | --- |
| Claude Code | `claude` + startup update notice + `claude update` | Update notice is part of the first-run experience |
| Codex | `codex` + version notice in session header | Show version, not just “update available” |
| npm/pnpm | `corepack` / version managers | Launcher should survive cache cleanup |
| VSCode | auto-update UI | Settings + update detail should live in the GUI |

dsh-deepseek-launcher applies the same three ideas to DSH:

1. **memorable command** (launcher),
2. **visible, dismissible update notice** (update UX),
3. **self-serve customization** (settings UI).

---

## 2. Target users

1. **Daily DSH web users** — the primary audience. They want to start the app
   without remembering npx flags and want to know when to update.
2. **Plugin authors** — this repo demonstrates the full community plugin
   surface: `dsh.bundle` patch, `dsh.client` injection, optional `webServer`
   routes, `settings.section` and `sidebar.footer.action` slots, locale
   dictionaries, atomic state persistence, and local `link:` installs.
3. **Teams / internal deployments** — they can fork the launcher name
   (`company-ds`), pin a private registry, and enforce a check interval via
   patch config.

---

## 3. Distribution path (most reliable first)

1. **Publish to npm** as `dsh-deepseek-launcher`.
   - `dsh plugin --profile web add dsh-deepseek-launcher` becomes the install
     line everywhere.
   - Keep `dsh.plugin` keywords and a clean `files` allowlist.
2. **Keep the local `link:` install working forever**.
   - This is the onboarding path for contributors and for people who want to
     test before publish. Our host plugin already resolves peer packages from
     the DSH profile, so a bare checkout has no `node_modules` requirement.
3. **Make it discoverable**:
   - `deepseek-harness`, `dsh-plugin`, `launcher`, `updater` npm keywords.
   - Bilingual README (already provided).
   - A 20-second GIF: `deepseek` starting DSH, then the web banner showing an
     update and the settings panel.
4. **Register in community lists**:
   - DeepSeek Harness docs / awesome-dsh lists if/when they exist.
   - GitHub topic `dsh-plugin`.
   - Post to developer communities (V2EX, X/Twitter, DSH discussions) with a
     reproducible demo rather than a feature list.

---

## 4. Web UI quality bar

The web surface must feel native to DSH. We use only official extension points:

| Surface | Slot | What it renders |
| --- | --- | --- |
| Composer | `conversation.input.dock` | Update banner + release details |
| Sidebar | `sidebar.footer.action` | Always-visible update entry |
| Settings | `settings.section` | Launcher + updater customization |

Rules we follow:

- Hand-written browser factory registered through `window.__ModuleLoader__`.
- Only `slots` is injected; `locale` is optional and falls back to zh.
- All colors come from DSH CSS variables (`--dsw-*`), so light/dark themes work.
- Every host failure degrades to “no UI” rather than a broken screen.
- Settings are persisted atomically under `$DSH_HOME/dsh-deepseek-launcher/`.

---

## 5. Upstream collaboration path

A successful plugin should also **shrink itself over time** by donating generic
parts upstream:

1. **Propose a built-in launcher alias**
   - The CLI already hardcodes the `web` alias. Suggest an opt-in
     `launcherName` / `profileAliases` config in `@deepseek-ai/dsh` so users
     get `deepseek` without a shell wrapper.
2. **Propose a core update-check service**
   - The registry check + semver compare + per-version dismissal in this
     plugin could become a small official `dsh-update-check` host package.
3. **Publish slot documentation**
   - This repo is a working example for `settings.section`,
     `conversation.input.dock` and `sidebar.footer.action`. A short upstream
     “how to write a web plugin” guide would multiply contributors.
4. **Keep compatibility promises**
   - Peer ranges are explicit, tests run against the current DSH rc line, and
     failures degrade instead of blocking boot. That is what makes a plugin
     safe to recommend upstream.

---

## 6. Release & feedback loop

- **Semver strictly.** 0.x minor bumps for features, patch bumps for fixes.
- **CHANGELOG.md is mandatory** — the plugin itself teaches users to care
  about release notes, so it must keep perfect ones.
- **Telemetry-free.** No metrics are collected. Growth is measured by npm
  downloads, GitHub stars/issues, and community install reports.
- **Issues as roadmap.** Prioritize:
  1. “command not on PATH” variants (fish, launchd, Windows),
  2. proxy/corporate registry cases,
  3. `latest` vs `next` update channels,
  4. multi-profile launchers.

---

## 7. Roadmap

### Phase 1 — launch (now)

- [x] Local `link:` install + npm-ready package
- [x] Customizable `deepseek` command
- [x] Update banner, sidebar badge, release details
- [x] Web settings panel
- [x] Bilingual docs and community strategy

### Phase 2 — ecosystem fit

- [ ] Publish to npm with release automation
- [ ] Add install/update GIF and usage screenshots
- [ ] GitHub Actions: `npm test`, `npm run check`, `npm pack --dry-run`
- [ ] `--update-channel latest|next` support
- [ ] Fish / Windows launcher variants

### Phase 3 — upstream

- [ ] Propose launcher alias and update-check service upstream
- [ ] Add plugin smoke tests against real DSH web profiles
- [ ] Create an awesome-dsh-plugins entry

---

## 8. Contribution guidelines

- Small PRs, one behavior per PR.
- Host logic must be pure and testable (`lib/index.js` exports the helpers).
- Browser code must stay dependency-free apart from React + `slots`/`locale`.
- New UI copy must ship complete `zh` and `en` dictionaries.
- Never block DSH boot; every external call must fail soft.
