/* global window, document, fetch, navigator */

// lib/client.js — browser half of dsh-deepseek-launcher.
//
// Three surfaces, one shared status store:
//   * conversation.input.dock  — dismissible update banner with release details
//   * sidebar.footer.action    — always-visible update entry (copy command)
//   * settings.section         — full settings panel: custom launcher command,
//                                bin dir, boot profile, update package/registry,
//                                check interval, live update info and controls
//
// Pure browser factory: no host imports; only the injected `slots` service,
// the optional `locale` service, and React.

window.__ModuleLoader__.load({
  id: "dsh-deepseek-launcher",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const React = require("react");
    const { useEffect, useState, useSyncExternalStore } = React;
    const { createPortal } = require("react-dom");
    const e = React.createElement;

    const LOCALE_NS = "deepseek-launcher";
    const API_BASE = "/api-deepseek-launcher";
    const POLL_MS = 30 * 60 * 1000;
    const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

    const DICT = {
      zh: {
        "settings.nav": "DeepSeek 启动器",
        "settings.title": "DeepSeek 启动器",
        "settings.intro": "自定义启动命令，并在 web 页面查看 DeepSeek Harness 的更新信息。保存后立即生效。",
        "settings.group.launcher": "启动命令",
        "launcherName.label": "命令名",
        "launcherName.hint": "安装到 binDir 下的可执行文件名，例如 deepseek、ds、dsh-web。",
        "binDir.label": "安装目录",
        "binDir.hint": "留空默认 ~/.local/bin；目录必须在 PATH 中。",
        "launchProfile.label": "启动 profile",
        "launchProfile.hint": "web / headless / tui，或你自定义的 profile 名。",
        "installLauncher.label": "自动安装启动命令",
        "installLauncher.hint": "关闭后不会创建或更新启动命令（已有插件命令会被移除）。",
        "settings.group.update": "更新检查",
        "packageName.label": "检查的 npm 包",
        "packageName.hint": "默认 @deepseek-ai/dsh。",
        "registry.label": "registry",
        "registry.hint": "留空依次尝试 npm_config_registry、registry.npmjs.org、registry.npmmirror.com。",
        "checkInterval.label": "检查间隔",
        "interval.1h": "1 小时",
        "interval.6h": "6 小时",
        "interval.12h": "12 小时",
        "interval.24h": "24 小时",
        "settings.group.status": "状态",
        "settings.save": "保存设置",
        "settings.saving": "保存中…",
        "settings.saved": "设置已保存",
        "settings.reset": "恢复已保存设置",
        "settings.checkNow": "立即检查",
        "settings.checking": "检查中…",
        "settings.copy": "复制",
        "settings.loading": "正在读取设置…",
        "settings.error": "保存失败：{error}",
        "status.current": "当前版本",
        "status.latest": "最新版本",
        "status.updateAvailable": "有新版本可用",
        "status.upToDate": "已是最新",
        "status.checkedAt": "上次检查",
        "status.registry": "registry",
        "status.lastError": "最近错误",
        "status.neverChecked": "尚未检查",
        "status.launcher": "启动器",
        "status.launcher.ready": "已安装：{path}",
        "status.launcher.pending": "正在准备…",
        "status.launcher.disabled": "已按设置关闭",
        "status.launcher.failed": "未安装：{reason}",
        "updateInfo.publishedAt": "发布时间",
        "updateInfo.description": "更新说明",
        "updateInfo.releaseNotes": "查看完整更新说明",
        "updateInfo.repository": "仓库",
        "updateInfo.distTags": "dist-tags",
        "updateInfo.command": "更新命令",
        "updateInfo.restart": "更新后重启",
        "banner.text": "DeepSeek Harness 有新版本 {latest}（当前 {current}）。",
        "banner.hint": "到终端执行更新命令后重启 {restart} 即可。",
        "action.copy": "复制更新命令",
        "action.dismiss": "忽略此版本",
        "action.refresh": "重新检查",
        "action.details": "更新详情",
        "action.hideDetails": "收起详情",
        "toast.copied": "更新命令已复制，到终端执行后重启",
        "toast.copyFailed": "复制失败，请手动执行：{command}",
        "sidebar.label": "更新 {latest}",
        "sidebar.title": "DeepSeek Harness {latest} 可用，点击复制更新命令",
        "top.latest": "已是最新",
        "top.update": "更新 {latest}",
        "top.hover.title.upToDate": "DeepSeek Harness 已是最新",
        "top.hover.title.update": "DeepSeek Harness 有新版本",
        "top.current": "当前版本",
        "top.latestVersion": "最新版本",
        "top.checked": "上次检查",
        "top.updateRestart": "更新并重启",
        "top.confirmRestart": "确认：更新并重启",
        "top.updating": "更新任务已启动，页面即将重启…",
      },
      en: {
        "settings.nav": "DeepSeek Launcher",
        "settings.title": "DeepSeek Launcher",
        "settings.intro": "Customize the launch command and watch DeepSeek Harness releases right here. Saved changes apply immediately.",
        "settings.group.launcher": "Launch command",
        "launcherName.label": "Command name",
        "launcherName.hint": "Executable name installed under binDir, e.g. deepseek, ds, dsh-web.",
        "binDir.label": "Install directory",
        "binDir.hint": "Empty defaults to ~/.local/bin; the directory must be on PATH.",
        "launchProfile.label": "Boot profile",
        "launchProfile.hint": "web / headless / tui, or any custom profile name.",
        "installLauncher.label": "Install launcher automatically",
        "installLauncher.hint": "When off, the plugin will not create or update the command (an owned command is removed).",
        "settings.group.update": "Update check",
        "packageName.label": "npm package to watch",
        "packageName.hint": "Defaults to @deepseek-ai/dsh.",
        "registry.label": "Registry",
        "registry.hint": "Empty tries npm_config_registry, registry.npmjs.org, registry.npmmirror.com.",
        "checkInterval.label": "Check interval",
        "interval.1h": "1 hour",
        "interval.6h": "6 hours",
        "interval.12h": "12 hours",
        "interval.24h": "24 hours",
        "settings.group.status": "Status",
        "settings.save": "Save settings",
        "settings.saving": "Saving…",
        "settings.saved": "Settings saved",
        "settings.reset": "Reset to saved settings",
        "settings.checkNow": "Check now",
        "settings.checking": "Checking…",
        "settings.copy": "Copy",
        "settings.loading": "Loading settings…",
        "settings.error": "Save failed: {error}",
        "status.current": "Current version",
        "status.latest": "Latest version",
        "status.updateAvailable": "Update available",
        "status.upToDate": "Up to date",
        "status.checkedAt": "Last checked",
        "status.registry": "Registry",
        "status.lastError": "Last error",
        "status.neverChecked": "Never checked",
        "status.launcher": "Launcher",
        "status.launcher.ready": "Installed: {path}",
        "status.launcher.pending": "Preparing…",
        "status.launcher.disabled": "Disabled by settings",
        "status.launcher.failed": "Not installed: {reason}",
        "updateInfo.publishedAt": "Published",
        "updateInfo.description": "Release notes",
        "updateInfo.releaseNotes": "View full release notes",
        "updateInfo.repository": "Repository",
        "updateInfo.distTags": "Dist-tags",
        "updateInfo.command": "Update command",
        "updateInfo.restart": "Restart after update",
        "banner.text": "DeepSeek Harness {latest} is available (current {current}).",
        "banner.hint": "Run the update command in your terminal, then restart {restart}.",
        "action.copy": "Copy update command",
        "action.dismiss": "Dismiss this version",
        "action.refresh": "Check again",
        "action.details": "Release details",
        "action.hideDetails": "Hide details",
        "toast.copied": "Update command copied — run it in your terminal, then restart",
        "toast.copyFailed": "Copy failed, run manually: {command}",
        "sidebar.label": "Update {latest}",
        "sidebar.title": "DeepSeek Harness {latest} is available — click to copy the update command",
        "top.latest": "Up to date",
        "top.update": "Update {latest}",
        "top.hover.title.upToDate": "DeepSeek Harness is up to date",
        "top.hover.title.update": "A new DeepSeek Harness release is available",
        "top.current": "Current version",
        "top.latestVersion": "Latest version",
        "top.checked": "Last checked",
        "top.updateRestart": "Update and restart",
        "top.confirmRestart": "Confirm: update and restart",
        "top.updating": "Update started — the page will reload shortly…",
      },
    };

    // One-shot stylesheet. CSS variables belong to the DSH web theme, so
    // light/dark modes follow automatically.
    if (typeof document !== "undefined" && !document.querySelector("style[data-dshdl]")) {
      const tag = document.createElement("style");
      tag.dataset.dshdl = "1";
      tag.textContent = [
        ".dshdl-banner{display:flex;align-items:center;gap:10px;box-sizing:border-box;",
        "max-width:var(--dsh-composer-card-max-width,720px);margin:0 auto 6px;padding:8px 12px;",
        "border:1px solid var(--dsw-alias-state-warn-label,var(--dsw-alias-border-l2));",
        "border-radius:12px;background:var(--dsw-alias-interactive-bg-hover);",
        "color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;}",
        ".dshdl-banner-main{flex:1;min-width:0;}",
        ".dshdl-banner-text{color:var(--dsw-alias-label-primary);}",
        ".dshdl-banner-hint{color:var(--dsw-alias-label-secondary);margin-top:2px;}",
        ".dshdl-details{margin-top:8px;padding:8px 10px;border-radius:10px;",
        "background:var(--dsw-alias-bg-base,transparent);border:1px solid var(--dsw-alias-border-l2);}",
        ".dshdl-details-row{display:flex;gap:8px;margin-top:4px;flex-wrap:wrap;}",
        ".dshdl-details-label{color:var(--dsw-alias-label-secondary);flex:none;}",
        ".dshdl-mono{font-family:" + MONO + ";font-size:12px;user-select:text;overflow-wrap:anywhere;}",
        ".dshdl-link{color:var(--dsw-alias-state-business-primary,var(--dsw-alias-button-info-fill));",
        "text-decoration:none;}",
        ".dshdl-dot{flex:none;width:8px;height:8px;border-radius:999px;",
        "background:var(--dsw-alias-state-warn-label,#e6a23c);}",
        ".dshdl-dot-ok{background:var(--dsw-alias-state-success-primary,#2ea44f);}",
        ".dshdl-button{box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;",
        "height:26px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);",
        "border-radius:999px;background:transparent;color:var(--dsw-alias-label-primary);",
        "font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap;}",
        ".dshdl-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-solid);}",
        ".dshdl-button.primary{background:var(--dsw-alias-button-info-fill,#2456e6);",
        "border-color:transparent;color:#fff;}",
        ".dshdl-button.primary:hover:not(:disabled){background:var(--dsw-alias-button-info-hover,#1c46c4);}",
        ".dshdl-button:disabled{opacity:.55;cursor:default;}",
        ".dshdl-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:10001;",
        "max-width:min(560px,calc(100vw - 32px));padding:10px 14px;border-radius:12px;",
        "background:var(--dsw-alias-bg-elevated,var(--dsw-alias-bg-base,#1f1f1f));",
        "color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-shadow-lv2,0 8px 24px rgba(0,0,0,.18));",
        "font-size:13px;line-height:20px;animation:dshdl-toast-in .18s ease-out;}",
        "@keyframes dshdl-toast-in{from{opacity:0;transform:translate(-50%,6px);}",
        "to{opacity:1;transform:translate(-50%,0);}}",
        ".dshdl-top{position:fixed;top:10px;right:14px;z-index:10000;display:flex;align-items:center;",
        "gap:6px;padding:5px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;",
        "background:var(--dsw-alias-bg-elevated,var(--dsw-alias-bg-base,#1f1f1f));",
        "color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;",
        "box-shadow:var(--dsw-shadow-lv2,0 4px 16px rgba(0,0,0,.12));cursor:default;}",
        ".dshdl-top-dot{flex:none;width:8px;height:8px;border-radius:999px;}",
        ".dshdl-top-dot.ok{background:var(--dsw-alias-state-success-primary,#2ea44f);}",
        ".dshdl-top-dot.warn{background:var(--dsw-alias-state-warn-label,#e6a23c);}",
        ".dshdl-top-dot.off{background:var(--dsw-alias-label-tertiary,#8a8f98);}",
        ".dshdl-top-pop{position:absolute;top:calc(100% + 8px);right:0;width:min(360px,calc(100vw - 28px));",
        "padding:12px 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;",
        "background:var(--dsw-alias-bg-elevated,var(--dsw-alias-bg-base,#1f1f1f));",
        "color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-shadow-lv3,0 12px 32px rgba(0,0,0,.22));}",
        ".dshdl-top-pop h4{margin:0 0 8px;font-size:13px;line-height:20px;}",
        ".dshdl-top-pop .row{display:flex;gap:8px;margin-top:4px;font-size:12px;line-height:18px;}",
        ".dshdl-top-pop .label{color:var(--dsw-alias-label-secondary);flex:none;}",
        ".dshdl-settings{display:flex;flex-direction:column;gap:16px;max-width:760px;",
        ".dshdl-settings .launcher{order:1;}",
        ".dshdl-settings .status{order:2;}",
        ".dshdl-settings .update{order:3;}",
        "color:var(--dsw-alias-label-primary);}",
        ".dshdl-settings h2{font-size:16px;line-height:24px;margin:0;}",
        ".dshdl-settings .intro{color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px;margin:2px 0 0;}",
        ".dshdl-card{border:1px solid var(--dsw-alias-border-l2);border-radius:14px;padding:14px 16px;}",
        ".dshdl-card h3{margin:0 0 10px;font-size:14px;line-height:20px;}",
        ".dshdl-field{display:flex;flex-direction:column;gap:4px;margin-bottom:10px;}",
        ".dshdl-field label{font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary);}",
        ".dshdl-field .hint{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}",
        ".dshdl-input,.dshdl-select{box-sizing:border-box;width:100%;height:32px;padding:6px 10px;",
        "border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-specific-input-major,var(--dsw-alias-bg-base));",
        "color:var(--dsw-alias-label-primary);font-size:13px;line-height:18px;}",
        ".dshdl-input:focus,.dshdl-select:focus{outline:none;border-color:var(--dsw-alias-state-business-primary);}",
        ".dshdl-check{display:flex;align-items:center;gap:8px;margin:4px 0 10px;font-size:13px;line-height:20px;}",
        ".dshdl-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;}",
        ".dshdl-status-grid{display:grid;grid-template-columns:minmax(120px,auto) 1fr;gap:6px 12px;",
        "font-size:13px;line-height:20px;margin-top:6px;}",
        ".dshdl-status-grid dt{color:var(--dsw-alias-label-secondary);margin:0;}",
        ".dshdl-status-grid dd{margin:0;overflow-wrap:anywhere;}",
        ".dshdl-badge{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 10px;",
        "border-radius:999px;font-size:12px;line-height:18px;",
        "background:var(--dsw-alias-interactive-bg-hover);}",
      ].join("\n");
      document.head.appendChild(tag);
    }

    function fill(text, params) {
      if (!params) return text;
      return String(text).replace(/\{(\w+)\}/g, (match, key) => (
        key in params ? String(params[key]) : match
      ));
    }

    let localeSvc = null;

    function useTranslate() {
      const [, force] = useState(0);
      useEffect(() => {
        if (!localeSvc) return undefined;
        return localeSvc.subscribe(() => force((x) => x + 1));
      }, []);
      return (key, params) => {
        if (!localeSvc) return fill(DICT.zh[key] || key, params);
        return localeSvc.bind(LOCALE_NS)(key, params);
      };
    }

    function translate(key, params) {
      if (!localeSvc) return fill(DICT.zh[key] || key, params);
      return localeSvc.bind(LOCALE_NS)(key, params);
    }

    function formatDate(value) {
      if (!value) return "—";
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return String(value);
      try {
        return date.toLocaleString();
      } catch {
        return date.toISOString();
      }
    }

    // Tiny shared store: one poller feeds the banner, sidebar and settings.
    const store = {
      status: null,
      settings: null,
      listeners: new Set(),
      started: false,
      revision: 0,
    };

    function emit(patch) {
      Object.assign(store, patch);
      store.revision += 1;
      for (const listener of store.listeners) listener();
    }

    async function loadStatus(force) {
      const url = force ? `${API_BASE}/refresh` : `${API_BASE}/status`;
      const init = force ? { method: "POST" } : undefined;
      try {
        const response = await fetch(url, init);
        const data = await response.json();
        if (data && data.ok && data.status) emit({ status: data.status });
      } catch {
        // Route unavailable / network error: keep the previous state.
      }
    }

    async function loadSettings() {
      try {
        const response = await fetch(`${API_BASE}/settings`);
        const data = await response.json();
        if (data && data.ok) emit({ settings: data });
      } catch {
        // Settings unavailable: render nothing for the settings panel.
      }
    }

    async function saveSettings(settings) {
      const response = await fetch(`${API_BASE}/settings`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      const data = await response.json();
      if (!data || !data.ok) throw new Error((data && data.error) || "save failed");
      emit({ settings: { ok: true, config: data.config, launcher: data.launcher }, status: data.status });
      return data;
    }

    async function dismissVersion(version) {
      try {
        const response = await fetch(`${API_BASE}/dismiss`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ version }),
        });
        const data = await response.json();
        if (data && data.ok && data.status) emit({ status: data.status });
      } catch {
        // Dismissal is best-effort; the banner simply stays.
      }
    }

    function subscribeStore(listener) {
      store.listeners.add(listener);
      if (!store.started) {
        store.started = true;
        void loadStatus(false);
        void loadSettings();
        window.setInterval(() => void loadStatus(false), POLL_MS);
      }
      return () => store.listeners.delete(listener);
    }

    function getRevision() {
      return store.revision;
    }

    function useStoreRevision() {
      return useSyncExternalStore(subscribeStore, getRevision, getRevision);
    }

    function useUpdateStatus() {
      useStoreRevision();
      return store.status;
    }

    function useSettingsData() {
      useStoreRevision();
      return store.settings;
    }

    function showToast(text) {
      if (typeof document === "undefined") return;
      document.querySelectorAll("[data-dshdl-toast]").forEach((node) => node.remove());
      const node = document.createElement("div");
      node.dataset.dshdlToast = "1";
      node.className = "dshdl-toast";
      node.textContent = text;
      document.body.appendChild(node);
      window.setTimeout(() => {
        node.style.transition = "opacity .2s ease";
        node.style.opacity = "0";
        window.setTimeout(() => node.remove(), 220);
      }, 3200);
    }

    async function copyUpdateCommand(status, t) {
      const command = (status && status.updateCommand) || "";
      try {
        await navigator.clipboard.writeText(command);
        showToast(t("toast.copied"));
      } catch {
        showToast(fill(t("toast.copyFailed"), { command }));
      }
    }


    async function startUpdateAndRestart(status, t) {
      const response = await fetch(`${API_BASE}/update-and-restart`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const data = await response.json();
      if (!data || !data.ok) throw new Error((data && data.error) || "update failed");
      showToast(t("top.updating"));
      return data;
    }

    function waitForServerReload() {
      let attempts = 0;
      const timer = window.setInterval(() => {
        attempts += 1;
        if (attempts > 90) {
          window.clearInterval(timer);
          return;
        }
        fetch(`${API_BASE}/status`, { cache: "no-store" })
          .then((response) => response.json())
          .then((data) => {
            if (data && data.ok) {
              window.clearInterval(timer);
              window.setTimeout(() => window.location.reload(), 300);
            }
          })
          .catch(() => {
            // Server is restarting; keep polling.
          });
      }, 2000);
    }

    function UpdateDetails({ status, t }) {
      const info = status.updateInfo || {};
      const rows = [];
      if (info.description) {
        rows.push(e("div", { className: "dshdl-details-row", key: "description" },
          e("span", { className: "dshdl-details-label" }, t("updateInfo.description")),
          e("span", { className: "dshdl-mono" }, info.description)));
      }
      if (info.publishedAt) {
        rows.push(e("div", { className: "dshdl-details-row", key: "publishedAt" },
          e("span", { className: "dshdl-details-label" }, t("updateInfo.publishedAt")),
          e("span", { className: "dshdl-mono" }, formatDate(info.publishedAt))));
      }
      if (info.repository) {
        rows.push(e("div", { className: "dshdl-details-row", key: "repository" },
          e("span", { className: "dshdl-details-label" }, t("updateInfo.repository")),
          e("span", { className: "dshdl-mono" }, info.repository)));
      }
      if (info.distTags && Object.keys(info.distTags).length > 0) {
        rows.push(e("div", { className: "dshdl-details-row", key: "distTags" },
          e("span", { className: "dshdl-details-label" }, t("updateInfo.distTags")),
          e("span", { className: "dshdl-mono" }, JSON.stringify(info.distTags))));
      }
      if (info.releaseNotesUrl) {
        rows.push(e("div", { className: "dshdl-details-row", key: "releaseNotes" },
          e("a", { className: "dshdl-link dshdl-mono", href: info.releaseNotesUrl, target: "_blank", rel: "noreferrer" },
            t("updateInfo.releaseNotes"))));
      }
      rows.push(e("div", { className: "dshdl-details-row", key: "command" },
        e("span", { className: "dshdl-details-label" }, t("updateInfo.command")),
        e("span", { className: "dshdl-mono" }, status.updateCommand || "")));
      rows.push(e("div", { className: "dshdl-details-row", key: "restart" },
        e("span", { className: "dshdl-details-label" }, t("updateInfo.restart")),
        e("span", { className: "dshdl-mono" }, status.restartCommand || "")));
      return e("div", { className: "dshdl-details" }, rows);
    }

    function UpdateBanner() {
      const status = useUpdateStatus();
      const t = useTranslate();
      const [busy, setBusy] = useState(false);
      const [open, setOpen] = useState(false);
      if (!status || status.showUpdate !== true) return null;
      return e("div", { className: "dshdl-banner", role: "status" },
        e("span", { className: "dshdl-dot" }),
        e("div", { className: "dshdl-banner-main" },
          e("div", { className: "dshdl-banner-text" },
            t("banner.text", { latest: status.latestVersion, current: status.currentVersion })),
          e("div", { className: "dshdl-banner-hint" },
            t("banner.hint", { restart: status.restartCommand || "deepseek" })),
          open && e(UpdateDetails, { status, t })),
        e("button", {
          type: "button",
          className: "dshdl-button",
          disabled: busy,
          onClick: () => setOpen((value) => !value),
        }, t(open ? "action.hideDetails" : "action.details")),
        e("button", {
          type: "button",
          className: "dshdl-button primary",
          disabled: busy,
          onClick: () => {
            setBusy(true);
            void copyUpdateCommand(status, t).finally(() => setBusy(false));
          },
        }, t("action.copy")),
        e("button", {
          type: "button",
          className: "dshdl-button",
          disabled: busy,
          onClick: () => {
            setBusy(true);
            void loadStatus(true).finally(() => setBusy(false));
          },
        }, t("action.refresh")),
        e("button", {
          type: "button",
          className: "dshdl-button",
          disabled: busy,
          onClick: () => {
            setBusy(true);
            void dismissVersion(status.latestVersion).finally(() => setBusy(false));
          },
        }, t("action.dismiss")));
    }


    // Fixed top-right status dot: green = current, yellow = update available.
    // Hover reveals release details and the one-click update + restart action.
    function TopStatusDot() {
      const status = useUpdateStatus();
      const t = useTranslate();
      const [open, setOpen] = useState(false);
      const [confirming, setConfirming] = useState(false);
      const [busy, setBusy] = useState(false);

      if (typeof document === "undefined") return null;

      const hasUpdate = !!(status && status.showUpdate === true);
      const dotClass = !status ? "off" : (status.updateAvailable ? "warn" : "ok");
      const label = !status
        ? "…"
        : hasUpdate
          ? t("top.update", { latest: status.latestVersion })
          : `v${status.currentVersion || ""}`;
      const info = status && status.updateInfo ? status.updateInfo : {};

      const runUpdate = () => {
        if (!confirming) {
          setConfirming(true);
          return;
        }
        setBusy(true);
        void startUpdateAndRestart(status, t)
          .then(() => {
            setOpen(false);
            waitForServerReload();
          })
          .catch((error) => {
            showToast(fill(t("settings.error"), { error: String((error && error.message) || error) }));
          })
          .finally(() => setBusy(false));
      };

      const top = e("div", {
        className: "dshdl-top",
        onMouseEnter: () => setOpen(true),
        onMouseLeave: () => {
          setOpen(false);
          setConfirming(false);
        },
      },
        e("span", { className: `dshdl-top-dot ${dotClass}` }),
        e("span", null, label),
        open && e("div", { className: "dshdl-top-pop" },
          e("h4", null, t(hasUpdate ? "top.hover.title.update" : "top.hover.title.upToDate")),
          e("div", { className: "row" },
            e("span", { className: "label" }, t("top.current")),
            e("span", { className: "dshdl-mono" }, status.currentVersion || "—")),
          e("div", { className: "row" },
            e("span", { className: "label" }, t("top.latestVersion")),
            e("span", { className: "dshdl-mono" }, status.latestVersion || "—")),
          e("div", { className: "row" },
            e("span", { className: "label" }, t("top.checked")),
            e("span", { className: "dshdl-mono" }, status.checkedAt ? formatDate(status.checkedAt) : t("status.neverChecked"))),
          info.description ? e("div", { className: "row" },
            e("span", { className: "label" }, t("updateInfo.description")),
            e("span", { className: "dshdl-mono" }, info.description)) : null,
          info.releaseNotesUrl ? e("div", { className: "row" },
            e("a", {
              className: "dshdl-link dshdl-mono",
              href: info.releaseNotesUrl,
              target: "_blank",
              rel: "noreferrer",
            }, t("updateInfo.releaseNotes"))) : null,
          hasUpdate ? e("div", { className: "row" },
            e("span", { className: "label" }, t("updateInfo.command")),
            e("span", { className: "dshdl-mono" }, status.updateCommand || "")) : null,
          hasUpdate ? e("div", { className: "dshdl-actions", style: { marginTop: "10px" } },
            e("button", {
              type: "button",
              className: "dshdl-button primary",
              disabled: busy,
              onClick: runUpdate,
            }, busy ? t("settings.checking") : t(confirming ? "top.confirmRestart" : "top.updateRestart")),
            e("button", {
              type: "button",
              className: "dshdl-button",
              disabled: busy,
              onClick: () => {
                setOpen(false);
                setConfirming(false);
              },
            }, t("action.dismiss"))) : null));
      return createPortal(top, document.body);
    }

    function SidebarBadge({ wide }) {
      const status = useUpdateStatus();
      const t = useTranslate();
      const top = e(TopStatusDot);
      if (!status || status.showUpdate !== true) return top;
      const rail = wide === false;
      const baseStyle = {
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        gap: "8px",
        background: "transparent",
        border: "none",
        color: "var(--dsw-alias-label-primary)",
        borderRadius: "12px",
        padding: rail ? "6px" : "6px 2px 6px 10px",
        fontSize: "14px",
        lineHeight: "22px",
        cursor: "pointer",
        width: "100%",
        minHeight: rail ? undefined : "34px",
      };
      const button = e("button", {
        type: "button",
        style: baseStyle,
        title: t("sidebar.title", { latest: status.latestVersion }),
        "aria-label": t("sidebar.title", { latest: status.latestVersion }),
        onClick: () => void copyUpdateCommand(status, t),
        onMouseEnter: (event) => {
          event.currentTarget.style.background = "var(--dsw-alias-interactive-bg-hover)";
        },
        onMouseLeave: (event) => {
          event.currentTarget.style.background = "transparent";
        },
      },
        e("span", { className: "dshdl-dot" }),
        !rail && t("sidebar.label", { latest: status.latestVersion }));
      return e(React.Fragment, null, top, button);
    }

    function LauncherStatus({ t }) {
      const data = useSettingsData();
      const launcher = (data && data.launcher) || {};
      let text = t("status.launcher.pending");
      if (launcher.installed === true) text = t("status.launcher.ready", { path: launcher.path || "" });
      else if (launcher.reason === "disabled by config") text = t("status.launcher.disabled");
      else if (launcher.reason) text = t("status.launcher.failed", { reason: launcher.reason });
      return e("div", { className: "dshdl-details-row" },
        e("span", { className: "dshdl-details-label" }, t("status.launcher")),
        e("span", { className: "dshdl-mono" }, text));
    }

    function SettingsSection() {
      const settings = useSettingsData();
      const status = useUpdateStatus();
      const t = useTranslate();
      const [draft, setDraft] = useState(null);
      const [busy, setBusy] = useState(false);
      const [checking, setChecking] = useState(false);

      useEffect(() => {
        if (settings && settings.config && draft === null) setDraft({ ...settings.config });
      }, [settings, draft]);

      if (!settings || !draft) return e("div", { className: "dshdl-settings" },
        e("p", null, t("settings.loading")));

      const patch = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
      const intervalOptions = [
        [3600000, t("interval.1h")],
        [21600000, t("interval.6h")],
        [43200000, t("interval.12h")],
        [86400000, t("interval.24h")],
      ];

      const save = () => {
        setBusy(true);
        void saveSettings(draft)
          .then(() => showToast(t("settings.saved")))
          .catch((error) => showToast(fill(t("settings.error"), { error: String((error && error.message) || error) })))
          .finally(() => setBusy(false));
      };

      return e("div", { className: "dshdl-settings" },
        e("h2", null, t("settings.title")),
        e("p", { className: "intro" }, t("settings.intro")),

        e("section", { className: "dshdl-card launcher" },
          e("h3", null, t("settings.group.launcher")),
          e("div", { className: "dshdl-field" },
            e("label", { htmlFor: "dshdl-launcher-name" }, t("launcherName.label")),
            e("input", {
              id: "dshdl-launcher-name",
              className: "dshdl-input",
              value: draft.launcherName || "",
              spellCheck: false,
              onChange: (event) => patch("launcherName", event.target.value),
            }),
            e("span", { className: "hint" }, t("launcherName.hint"))),
          e("div", { className: "dshdl-field" },
            e("label", { htmlFor: "dshdl-bin-dir" }, t("binDir.label")),
            e("input", {
              id: "dshdl-bin-dir",
              className: "dshdl-input",
              value: draft.binDir || "",
              spellCheck: false,
              placeholder: "~/.local/bin",
              onChange: (event) => patch("binDir", event.target.value),
            }),
            e("span", { className: "hint" }, t("binDir.hint"))),
          e("div", { className: "dshdl-field" },
            e("label", { htmlFor: "dshdl-profile" }, t("launchProfile.label")),
            e("select", {
              id: "dshdl-profile",
              className: "dshdl-select",
              value: draft.launchProfile || "web",
              onChange: (event) => patch("launchProfile", event.target.value),
            },
              ["web", "headless", "tui", draft.launchProfile]
                .filter((profile, index, all) => profile && all.indexOf(profile) === index)
                .map((profile) => e("option", { key: profile, value: profile }, profile))),
            e("span", { className: "hint" }, t("launchProfile.hint"))),
          e("label", { className: "dshdl-check" },
            e("input", {
              type: "checkbox",
              checked: draft.installLauncher !== false,
              onChange: (event) => patch("installLauncher", event.target.checked),
            }),
            e("span", null, t("installLauncher.label"))),
          e("div", { className: "hint" }, t("installLauncher.hint"))),

        e("section", { className: "dshdl-card update" },
          e("h3", null, t("settings.group.update")),
          e("div", { className: "dshdl-field" },
            e("label", { htmlFor: "dshdl-package" }, t("packageName.label")),
            e("input", {
              id: "dshdl-package",
              className: "dshdl-input",
              value: draft.packageName || "",
              spellCheck: false,
              onChange: (event) => patch("packageName", event.target.value),
            }),
            e("span", { className: "hint" }, t("packageName.hint"))),
          e("div", { className: "dshdl-field" },
            e("label", { htmlFor: "dshdl-registry" }, t("registry.label")),
            e("input", {
              id: "dshdl-registry",
              className: "dshdl-input",
              value: draft.registry || "",
              spellCheck: false,
              placeholder: "https://registry.npmjs.org",
              onChange: (event) => patch("registry", event.target.value),
            }),
            e("span", { className: "hint" }, t("registry.hint"))),
          e("div", { className: "dshdl-field" },
            e("label", { htmlFor: "dshdl-interval" }, t("checkInterval.label")),
            e("select", {
              id: "dshdl-interval",
              className: "dshdl-select",
              value: String(draft.checkIntervalMs || 21600000),
              onChange: (event) => patch("checkIntervalMs", Number(event.target.value)),
            },
              intervalOptions.map(([value, label]) => e("option", { key: String(value), value: String(value) }, label))),
            e("span", { className: "hint" }, "60s — 24h"))),

        e("section", { className: "dshdl-card status" },
          e("h3", null, t("settings.group.status")),
          e("dl", { className: "dshdl-status-grid" },
            e("dt", null, t("status.current")),
            e("dd", null, e("span", { className: "dshdl-mono" }, status ? status.currentVersion || "—" : "—")),
            e("dt", null, t("status.latest")),
            e("dd", null, e("span", { className: "dshdl-mono" }, status ? status.latestVersion || "—" : "—")),
            e("dt", null, t("status.checkedAt")),
            e("dd", null, e("span", { className: "dshdl-mono" },
              status && status.checkedAt ? formatDate(status.checkedAt) : t("status.neverChecked"))),
            e("dt", null, t("status.registry")),
            e("dd", null, e("span", { className: "dshdl-mono" }, status ? status.registry || "—" : "—")),
            status && status.lastError ? e("dt", { key: "error" }, t("status.lastError")) : null,
            status && status.lastError ? e("dd", { key: "error-value", className: "dshdl-mono" }, status.lastError) : null),
          e("div", { className: "dshdl-details-row", style: { marginTop: "10px" } },
            e("span", { className: "dshdl-badge" },
              e("span", { className: status && status.updateAvailable ? "dshdl-dot" : "dshdl-dot dshdl-dot-ok" }),
              status && status.updateAvailable ? t("status.updateAvailable") : t("status.upToDate"))),
          e(LauncherStatus, { t }),
          status && status.showUpdate ? e(UpdateDetails, { status, t }) : null,
          e("div", { className: "dshdl-actions" },
            e("button", {
              type: "button",
              className: "dshdl-button primary",
              disabled: checking,
              onClick: () => {
                setChecking(true);
                void loadStatus(true).finally(() => setChecking(false));
              },
            }, checking ? t("settings.checking") : t("settings.checkNow")),
            status && status.showUpdate ? e("button", {
              type: "button",
              className: "dshdl-button",
              onClick: () => void copyUpdateCommand(status, t),
            }, t("settings.copy")) : null)),

        e("div", { className: "dshdl-actions" },
          e("button", {
            type: "button",
            className: "dshdl-button primary",
            disabled: busy,
            onClick: save,
          }, busy ? t("settings.saving") : t("settings.save")),
          e("button", {
            type: "button",
            className: "dshdl-button",
            disabled: busy,
            onClick: () => {
              setDraft(settings && settings.config ? { ...settings.config } : draft);
            },
          }, t("settings.reset"))));
    }

    const name = "deepseek-launcher";
    const inject = ["slots"];

    function apply(ctx) {
      const locale = ctx.get("locale");
      if (locale && typeof locale.register === "function" && typeof locale.bind === "function") {
        localeSvc = locale;
        ctx.effect(() => locale.register(LOCALE_NS, { zh: DICT.zh, en: DICT.en }));
      }
      ctx.effect(() =>
        ctx.slots.register(
          { name: "conversation.input.dock", id: "dsh-deepseek-launcher-notice", order: -10 },
          UpdateBanner,
        ));
      ctx.effect(() =>
        ctx.slots.register(
          { name: "sidebar.footer.action", id: "dsh-deepseek-launcher", order: 30 },
          SidebarBadge,
        ));
      ctx.effect(() =>
        ctx.slots.register(
          {
            name: "settings.section",
            id: "dsh-deepseek-launcher-settings",
            order: 30,
            label: () => translate("settings.nav"),
          },
          SettingsSection,
        ));
    }

    module.exports = { name, inject, apply };
    return module.exports;
  },
});
