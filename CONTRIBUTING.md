# Contributing

Thanks for helping make DeepSeek Harness friendlier.

## Ground rules

- Keep DSH boot safe: external calls fail soft, launcher writes are idempotent
  and marker-guarded.
- Keep the browser half dependency-free: React and the injected `slots`
  service only.
- Ship complete `zh` and `en` dictionaries for any new UI copy.
- Keep the plugin installable as a bare local checkout via
  `dsh plugin --profile web add .`.

## Local development

```bash
npm run check
npm test
```

For an end-to-end smoke test, install into a throwaway profile and boot it on
another port:

```bash
rm -rf /tmp/dshdl-smoke && mkdir -p /tmp/dshdl-smoke
DSH_HOME=/tmp/dshdl-smoke \
  node "$HOME/.dsh/profiles/node_modules/@deepseek-ai/dsh/lib/bin.js" \
  plugin --profile web add "$PWD"
DSH_HOME=/tmp/dshdl-smoke \
  node "$HOME/.dsh/profiles/node_modules/@deepseek-ai/dsh/lib/bin.js" \
  web --port 3097
```

Then check:

- `curl http://127.0.0.1:3097/api-deepseek-launcher/status`
- `curl http://127.0.0.1:3097/api-deepseek-launcher/settings`
- the served client bundle at `/plugins/dsh-deepseek-launcher/client.js`

## Commit conventions

- `feat:` new user-facing behavior
- `fix:` bug fix
- `docs:` README/community docs
- `test:` tests only
- `chore:` tooling and release chores

## Pull requests

One behavior per PR. Include the motivation, a screenshot/GIF for UI changes,
and a CHANGELOG entry under `Unreleased`.
