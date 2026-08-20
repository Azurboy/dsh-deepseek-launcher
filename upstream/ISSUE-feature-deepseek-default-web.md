# Issue 标题

为 `@deepseek-ai/dsh` 增加 `deepseek` 启动命令：裸命令默认启动 web profile

# Issue 正文

<!-- 标题写中文行动或结果句；外露正文不超过 50 单位。 -->
安装 `@deepseek-ai/dsh` 后，用户敲 `deepseek` 即可启动 web profile；现有 `dsh` 行为不变。

<details>
<summary>验收与细节</summary>

- 验收条件：
  1. `npm install -g @deepseek-ai/dsh` 后，`dsh` 与 `deepseek` 两个 bin 同时存在。
  2. 裸 `deepseek` 的解析结果等于 `dsh web`：`{ mode: 'profile', profile: 'web', patches: [], args: [] }`。
  3. `deepseek --port 8080` 等于 `dsh web --port 8080`，应用参数原样透传。
  4. `deepseek --profile headless "run the tests"` 等于 `dsh --profile headless "run the tests"`。
  5. `deepseek web`、`deepseek plugin ...`、`deepseek --dump-config` 等显式模式保持可用。
  6. `deepseek --help` 显示 web app 帮助并 exit 0，不启动服务（usage 行暂时仍为 `dsh --profile web`，与 `dsh web --help` 一致）。
  7. 裸 `dsh` 仍报 `--profile <name> is required`；所有现有 `dsh` 行为不变。

- 用户或模型可见变化：
  - 用户安装后可直接敲 `deepseek` 启动浏览器界面，不再需要记 `npx @deepseek-ai/dsh web` 或 `dsh web`。
  - 帮助文本新增 `deepseek` 默认 web 的示例。

- 测试证据：
  - `apps/cli/tests/args.spec.ts` 新增 `deepseek` 解析用例，8 tests pass。
  - `apps/cli/tests/built-bin.e2e.ts` 新增 built `deepseek` 的 help / dump-config 验收，19 tests pass。
  - `tsc -b apps/cli/tsconfig.json`、oxlint、tsdown 构建通过。
  - translation pairing 与 doc-budgets 检查通过。

</details>
