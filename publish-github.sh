#!/bin/bash
# 上传到 GitHub：先交互式登录 gh，再创建公开仓库并推送。
# 用法：bash publish-github.sh
set -euo pipefail
cd "$(dirname "$0")"

if ! gh auth status >/dev/null 2>&1; then
  gh auth login
fi

gh repo create Azurboy/dsh-deepseek-launcher \
  --public \
  --source=. \
  --push \
  --description "A Codex / Claude Code style launcher and release-notice plugin for DeepSeek Harness"
