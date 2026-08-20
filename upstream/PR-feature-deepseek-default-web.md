# PR 标题

`feat(cli): add deepseek command with web as the default profile`

# PR 正文

关联 Issue：Fixes #<官方 Issue 编号>

## 变更

- `apps/cli/src/args.ts`：`parseDshArgs` 增加可选 `DshArgsOptions { commandName?, defaultProfile? }`。
  - 未给 `--profile` 且存在 `defaultProfile` 时，裸调用解析到该 profile。
  - `dsh` 入口不传该选项，行为与现状完全一致（裸调用仍报 `--profile <name> is required`）。
- 新增 `apps/cli/src/deepseek.ts`：以 `commandName: 'deepseek'`、`defaultProfile: 'web'` 调用同一解析器。
- 新增 `apps/cli/src/launch.ts`：从 `bin.ts` 抽出共享 dispatch（`readVersion` / `loadEnvironment` / `runInvocation`），`bin.ts` 与 `deepseek.ts` 复用，避免两份模式路由。
- `apps/cli/package.json`：`bin` 增加 `"deepseek": "lib/deepseek.js"`。
- `apps/cli/tsdown.config.ts`：双入口输出 `lib/bin.js` 与 `lib/deepseek.js`。
- 文档：`apps/cli/README` 与 `reference` 双语更新，并新增 Agent Note `2026-08-20-deepseek-default-web.md`（中英 + i18n 记录）。

## 用户可见结果

```sh
deepseek                              # 等于 dsh web
deepseek --port 8080                  # 等于 dsh web --port 8080
deepseek --profile headless "task"    # 等于 dsh --profile headless "task"
deepseek plugin --profile tui add x   # 显式模式仍可用
```

`deepseek --help` 交给 web app 打印，因此 usage 行目前仍是 `dsh --profile web`（与 `dsh web --help` 相同）；把应用侧 usage 改成 `deepseek` 是独立改动，本 PR 不做。

## 验证

| 检查 | 结果 |
| --- | --- |
| `pnpm exec vitest run apps/cli/tests/args.spec.ts` | 8 passed |
| `pnpm exec vitest run --config vitest.e2e.config.ts apps/cli/tests/built-bin.e2e.ts` | 19 passed |
| `pnpm exec tsc -b apps/cli/tsconfig.json` | 0 errors |
| `pnpm exec oxlint apps/cli/src/... apps/cli/tests/...` | 0 warnings |
| `pnpm run verify-translation-pairing`（三组） | consistent |
| `pnpm run verify-doc-budgets` | pass |
| `pnpm run build` + built `deepseek` help / dump-config smoke | pass |

## 为什么这样设计

- 不新增第三方 wrapper：命令随 `@deepseek-ai/dsh` 发布，安装即得。
- 不改裸 `dsh` 默认值：避免破坏既有脚本。
- 解析器只加一个可选参数，`dsh` 路径零行为变化。
- 共享 dispatch 抽到 `launch.ts`，两个入口不会漂移。
