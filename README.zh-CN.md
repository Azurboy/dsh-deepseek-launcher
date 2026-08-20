# dsh-deepseek-launcher

[English](./README.md) | 简体中文

> 给 DeepSeek Harness 一个像 **Codex / Claude Code** 一样的启动体验：
> 一个好记的命令、一个会自己提示新版本的 Web UI、以及一套可自定义的启动设置。

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![DeepSeek Harness](https://img.shields.io/badge/DSH-%400.1.0--rc.7-4D6BFE)](https://github.com/deepseek-ai/deepseek-harness)
[![Node](https://img.shields.io/badge/node-%3E%3D22.18-green)](./package.json)

---

## 这个插件做什么

| 能力 | 默认行为 | 自定义方式 |
| --- | --- | --- |
| 启动命令 | `deepseek` 启动 `web` profile | 命令名、安装目录、启动 profile 均可在 Web UI 或 patch 中修改 |
| 更新提示 | 每 6 小时检查 `@deepseek-ai/dsh`，更新时在输入框上方和侧边栏提示 | 可改包名、registry、检查间隔 |
| 更新详情 | 显示当前/最新版本、发布时间、描述、仓库和 release notes 链接 | — |
| Web 设置面板 | Settings → DeepSeek Launcher | 保存即时生效，无需重启 DSH |

---

## 功能

### 1. 好记且可自定义的启动命令

插件会幂等安装一个带标记的启动器（默认 `~/.local/bin/deepseek`）：

- 优先使用全局 `dsh`
- 其次使用 profile 内已解析的 `@deepseek-ai/dsh` CLI（离线可用）
- 最后回退 `npx`，并使用 DSH 专用 npm 缓存，绕开 `~/.npm` 里历史 root 文件的 EPERM
- 只覆盖带 `# installed by dsh-deepseek-launcher` 标记的文件，绝不覆盖外来文件
- 在 Web UI 里改成 `ds`、`dsh-web` 或任何合法命令名，保存后旧命令（如果是插件所有）会被安全移除

```bash
deepseek                 # 启动 web
deepseek --port 8080     # 透传 web 参数
```

### 2. Web 页面里的更新提示与更新详情

宿主端从 npm registry 抓取完整 release 元数据，浏览器端渲染：

- 右上角常驻状态点：绿色 = 最新，黄色 = 有更新；悬停显示更新详情，并可一键更新并重启
- 输入框上方的可折叠横幅：`有新版本 x（当前 y）`
- 侧边栏底部更新入口：没打开会话时也可见
- 详情包含：版本号、发布时间、包描述、仓库、dist-tags、release notes 链接
- 一键复制更新命令，例如 `npm install -g @deepseek-ai/dsh@0.2.0`
- 支持“重新检查”和“忽略此版本”（按版本记忆，新版本出现会重新提示）

### 3. 完整的 Web 设置面板

`Settings → DeepSeek Launcher` 里可以实时修改：

- `launcherName`：启动命令名
- `binDir`：启动器安装目录（必须在 `PATH` 中）
- `launchProfile`：要启动的 profile（`web` / `headless` / `tui` / 自定义）
- `installLauncher`：是否自动安装/更新启动命令
- `packageName`：要检查的 npm 包
- `registry`：npm registry（留空自动回退）
- `checkIntervalMs`：检查间隔（1h / 6h / 12h / 24h）

---

## 安装

### 方式 A：npm registry（发布后）

```bash
dsh plugin --profile web add dsh-deepseek-launcher
```

### 方式 B：本地源码目录（社区标准 link 安装）

```bash
cd /path/to/dsh-deepseek-launcher
dsh plugin --profile web add .
```

`dsh plugin` 会写入 profile 的 `package.json` / `pnpm-lock.yaml`，并自动把带 `dsh.bundle` 的包加入 `dsh.profile.bundles`。

安装后重启 web profile：

```bash
bash ~/ALL_Projects/deepseekHarness/restart-dsh.sh
```

---

## 配置

所有配置在 `cordis.patch.yml` 中是首次启动默认值，之后以 Web UI 保存的 `$DSH_HOME/dsh-deepseek-launcher/settings.json` 为准：

```yaml
- id: deepseek-launcher
  config:
    checkIntervalMs: 21600000      # 默认 6 小时
    packageName: '@deepseek-ai/dsh'
    registry: ''                   # npm_config_registry → npmjs → npmmirror
    installLauncher: true
    launcherName: deepseek         # 启动命令名
    binDir: ''                     # 默认 ~/.local/bin
    launchProfile: web             # 启动哪个 profile
```

---

## 架构

```text
┌─────────────────────────────── dsh web profile ───────────────────────────────┐
│                                                                               │
│  cordis.patch.yml  ──>  host: dsh-deepseek-launcher                           │
│     · ensureLauncher()      幂等安装 / 更新 / 移除启动命令                     │
│     · fetchReleaseInfo()    检查 npm registry + 缓存 release 元数据           │
│     · /api-deepseek-launcher/*                                               │
│                                                                               │
│  browser half (lib/client.js, ModuleLoader factory)                           │
│     · conversation.input.dock   更新横幅 + 详情                                │
│     · sidebar.footer.action     侧边栏更新入口                                 │
│     · settings.section          自定义设置面板                                 │
└───────────────────────────────────────────────────────────────────────────────┘
```

数据落盘（原子写）：

- `$DSH_HOME/dsh-deepseek-launcher/settings.json` — 用户设置
- `$DSH_HOME/dsh-deepseek-launcher/update-state.json` — 更新检查缓存

---

## API

| 路由 | 说明 |
| --- | --- |
| `GET /api-deepseek-launcher/status` | 当前状态（版本、更新详情、启动器状态） |
| `POST /api-deepseek-launcher/refresh` | 立即重新检查 |
| `POST /api-deepseek-launcher/dismiss` | 忽略当前版本 |
| `POST /api-deepseek-launcher/update-and-restart` | 一键更新并重启（需 `{confirm:true}`） |
| `GET /api-deepseek-launcher/settings` | 读取当前设置 |
| `POST /api-deepseek-launcher/settings` | 保存设置并即时应用 |

---

## 开发

```bash
npm run check   # 语法检查
npm test        # node:test 单元测试
```

目录结构：

```text
cordis.patch.yml    宿主插件挂载补丁（bundle layer）
lib/index.js        宿主端：启动器 + 更新检查 + API 路由 + 设置持久化
lib/client.js       浏览器端：横幅 + 侧边栏 + 设置面板
lib/index.d.ts      类型声明
test/               单元测试
```

---

## 社区

想参与生态建设？见 [COMMUNITY.md](./COMMUNITY.md)。

## License

[MIT](./LICENSE)
