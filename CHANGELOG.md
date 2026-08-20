# Changelog

## Unreleased

- Community docs: COMMUNITY.md, CONTRIBUTING.md, polished bilingual README.

## 0.2.0 - 2026-08-20

- Fixed top-right status dot: green = latest, yellow = update; hover shows release details.
- One-click update + restart from the top indicator (detached, logged, confirmation-gated).
- Status section in Settings moved above the update-check settings.
- Web settings panel (`settings.section`) for launcher name, bin dir, boot profile, package, registry and check interval.
- Release metadata in the web UI: publish time, description, repository, dist-tags and release-notes link.
- Custom launcher command with safe removal of the previous plugin-owned command.
- Host settings API: `GET/POST /api-deepseek-launcher/settings`.
- Launcher resolution order: global `dsh` → profile DSH CLI → npx (DSH-owned npm cache).
- Runtime settings persisted to `$DSH_HOME/dsh-deepseek-launcher/settings.json`.

## 0.1.0 - 2026-08-20

- Initial release: `deepseek` launcher, 6h cached update check, update banner and sidebar badge, per-version dismissal.
