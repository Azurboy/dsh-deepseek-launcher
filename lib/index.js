/**
 * dsh-deepseek-launcher — host half.
 *
 * What this plugin does, in Codex / Claude Code launcher style:
 *
 *  1. Launcher: idempotently installs a small shell wrapper (default command
 *     `deepseek`) into the user bin dir (default `~/.local/bin`). The command
 *     name, bin dir and boot profile are user-customizable from the web UI.
 *     The wrapper resolves: global `dsh` > the DSH profile's resolved CLI >
 *     npx (with DSH's own npm cache, so legacy root-owned ~/.npm files can
 *     never break the fallback). Existing non-plugin files are never
 *     overwritten (guarded by a marker line).
 *
 *  2. Update check: resolves the installed @deepseek-ai/dsh version, fetches
 *     the configured npm registry on a cached schedule (default every 6h),
 *     keeps the full release metadata (version, publish time, description,
 *     repository/release-notes link), persists it under
 *     $DSH_HOME/dsh-deepseek-launcher, and serves it to the browser half.
 *
 *  3. Web settings: /api-deepseek-launcher/settings reads/writes the plugin's
 *     persisted settings file; the browser half renders a full settings
 *     section plus the update banner and sidebar badge.
 *
 * The plugin never blocks boot. Launcher install, the first update check and
 * every failure degrade to a warning plus an empty/no-update UI state.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { chmod, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';

/** Stable Cordis plugin name. */
export const name = 'deepseek-launcher';

const STATE_DIR = 'dsh-deepseek-launcher';
const STATE_FILE = 'update-state.json';
const SETTINGS_FILE = 'settings.json';
const WRAPPER_MARKER = '# installed by dsh-deepseek-launcher';
const DEFAULT_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;
const DEFAULT_PACKAGE_NAME = '@deepseek-ai/dsh';
const DEFAULT_LAUNCHER_NAME = 'deepseek';
const DEFAULT_LAUNCH_PROFILE = 'web';
const SETTING_KEYS = [
  'checkIntervalMs',
  'packageName',
  'registry',
  'installLauncher',
  'launcherName',
  'binDir',
  'launchProfile',
];

/* ------------------------------------------------------------------ utils */

function dshHome(env = process.env) {
  return env.DSH_HOME || join(homedir(), '.dsh');
}

function stateDir(env = process.env) {
  return join(dshHome(env), STATE_DIR);
}

function defaultSettings() {
  return {
    checkIntervalMs: DEFAULT_CHECK_INTERVAL_MS,
    packageName: DEFAULT_PACKAGE_NAME,
    registry: '',
    installLauncher: true,
    launcherName: DEFAULT_LAUNCHER_NAME,
    binDir: '',
    launchProfile: DEFAULT_LAUNCH_PROFILE,
  };
}

/** Loader schema when Schemastery is resolvable; plain merge fallback otherwise. */
function loadSchemastery() {
  const anchors = [
    join(dshHome(), 'profiles', 'web', 'package.json'),
    join(dshHome(), 'profiles', 'package.json'),
    import.meta.url,
  ];
  for (const anchor of anchors) {
    try {
      return createRequire(anchor)('@deepseek-ai/schemastery');
    } catch {
      // Try the next anchor.
    }
  }
  return null;
}

const schemastery = loadSchemastery();

/** Loader config; every key is overridable from the profile patch layer. */
export const Config = schemastery
  ? schemastery.object({
    checkIntervalMs: schemastery.number().min(60000).default(DEFAULT_CHECK_INTERVAL_MS),
    packageName: schemastery.string().default(DEFAULT_PACKAGE_NAME),
    registry: schemastery.string().default(''),
    installLauncher: schemastery.boolean().default(true),
    launcherName: schemastery.string().default(DEFAULT_LAUNCHER_NAME),
    binDir: schemastery.string().default(''),
    launchProfile: schemastery.string().default(DEFAULT_LAUNCH_PROFILE),
  })
  : {
    merge(...configs) {
      const merged = defaultSettings();
      for (const value of configs) {
        if (value && typeof value === 'object') Object.assign(merged, value);
      }
      return merged;
    },
  };

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error && error.code === 'ENOENT') return undefined;
    throw error;
  }
}

function readJsonSync(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

async function writeJsonAtomic(file, value) {
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
    await rename(tmp, file);
  } catch (error) {
    await rm(tmp, { force: true });
    throw error;
  }
}

/** Minimal semver comparator: numeric core, then standard prerelease rules. */
function parseVersion(input) {
  const raw = String(input ?? '').trim().replace(/^[=v]/, '');
  const [core = '0.0.0', prerelease = ''] = raw.split('-');
  const parts = core.split('.').map((part) => {
    const value = Number.parseInt(part, 10);
    return Number.isFinite(value) ? value : 0;
  });
  while (parts.length < 3) parts.push(0);
  return { parts: parts.slice(0, 3), prerelease: prerelease ? prerelease.split('.') : [] };
}

function comparePrerelease(left, right) {
  if (left.length === 0 && right.length === 0) return 0;
  if (left.length === 0) return 1;
  if (right.length === 0) return -1;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const a = left[index];
    const b = right[index];
    if (a === undefined) return -1;
    if (b === undefined) return 1;
    const aNum = /^\d+$/.test(a) ? Number(a) : undefined;
    const bNum = /^\d+$/.test(b) ? Number(b) : undefined;
    if (aNum !== undefined && bNum !== undefined) {
      if (aNum !== bNum) return aNum < bNum ? -1 : 1;
    } else if (aNum !== undefined) {
      return -1;
    } else if (bNum !== undefined) {
      return 1;
    } else if (a !== b) {
      return a < b ? -1 : 1;
    }
  }
  return 0;
}

export function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  for (let index = 0; index < 3; index += 1) {
    if (a.parts[index] !== b.parts[index]) return a.parts[index] < b.parts[index] ? -1 : 1;
  }
  return comparePrerelease(a.prerelease, b.prerelease);
}

function isVersionLike(value) {
  return typeof value === 'string' && /^v?\d+\.\d+\.\d+/.test(value.trim());
}

function safeName(value, fallback) {
  const text = String(value ?? '').trim();
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(text) ? text : fallback;
}

/** Merge + validate user settings. Invalid values degrade to defaults. */
export function normalizeSettings(input, base = defaultSettings()) {
  const source = input && typeof input === 'object' ? input : {};
  const config = { ...base };
  const errors = [];
  if (source.checkIntervalMs !== undefined) {
    const value = Number(source.checkIntervalMs);
    if (Number.isFinite(value) && value >= 60000) config.checkIntervalMs = Math.trunc(value);
    else errors.push(`checkIntervalMs must be >= 60000 (got ${String(source.checkIntervalMs)})`);
  }
  if (source.packageName !== undefined) {
    const value = String(source.packageName).trim();
    if (value && !/\s/.test(value)) config.packageName = value;
    else errors.push('packageName must be a non-empty npm package name');
  }
  if (source.registry !== undefined) {
    config.registry = String(source.registry).trim().replace(/\/+$/, '');
  }
  if (source.installLauncher !== undefined) {
    config.installLauncher = source.installLauncher === true || source.installLauncher === 'true';
  }
  if (source.launcherName !== undefined) {
    const value = safeName(source.launcherName, '');
    if (value) config.launcherName = value;
    else errors.push('launcherName may contain only letters, digits, dot, dash and underscore');
  }
  if (source.binDir !== undefined) {
    config.binDir = String(source.binDir).trim();
  }
  if (source.launchProfile !== undefined) {
    const value = safeName(source.launchProfile, '');
    if (value) config.launchProfile = value;
    else errors.push('launchProfile may contain only letters, digits, dot, dash and underscore');
  }
  return { config, errors };
}

function launcherScript(config) {
  const packageName = config.packageName || DEFAULT_PACKAGE_NAME;
  const profile = config.launchProfile || DEFAULT_LAUNCH_PROFILE;
  return `#!/bin/sh
${WRAPPER_MARKER}
# Launch a DeepSeek Harness profile via the memorable "${config.launcherName}" command.
# Resolution order: stable global dsh > DSH profile's resolved CLI > npx.
# ~/.npm may contain legacy root-owned files that make npx fail with EPERM;
# the npx fallback uses DSH's own npm cache and never touches ~/.npm.
if command -v dsh >/dev/null 2>&1; then
  exec dsh --profile "${profile}" "$@"
fi
DSH_HOME_DIR="\${DSH_HOME:-\$HOME/.dsh}"
DSH_BIN="\$DSH_HOME_DIR/profiles/node_modules/@deepseek-ai/dsh/lib/bin.js"
if [ -f "\$DSH_BIN" ]; then
  exec node "\$DSH_BIN" --profile "${profile}" "$@"
fi
NPM_CACHE="\${DSH_NPM_CACHE:-\$HOME/.dsh/.npm-cache}"
export NPM_CONFIG_CACHE="\$NPM_CACHE"
export npm_config_cache="\$NPM_CACHE"
mkdir -p "\$NPM_CACHE" 2>/dev/null || true
exec npx --yes ${packageName} --profile "${profile}" "$@"
`;
}

/* ------------------------------------------------------------- update state */

async function loadState(file) {
  const parsed = await readJson(file);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  return {
    currentVersion: null,
    latestVersion: null,
    updateAvailable: false,
    dismissedVersion: null,
    checkedAt: null,
    registry: null,
    lastError: null,
    releaseInfo: null,
  };
}

async function saveState(file, state) {
  try {
    await writeJsonAtomic(file, state);
  } catch {
    // Persistence is best-effort: a read-only home still lets the in-memory
    // status drive this process's web UI.
  }
}

/** Resolve the installed harness CLI version from the active installation. */
export function resolveInstalledVersion(packageName, fromUrl = import.meta.url, env = process.env) {
  const candidates = [];
  try {
    candidates.push(createRequire(fromUrl).resolve(`${packageName}/package.json`));
  } catch {
    // Linked checkouts resolve by their real path; fall back to DSH home below.
  }
  const home = dshHome(env);
  candidates.push(
    join(home, 'profiles', 'web', 'node_modules', packageName, 'package.json'),
    join(home, 'profiles', 'node_modules', packageName, 'package.json'),
  );
  for (const manifestPath of candidates) {
    try {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      if (typeof manifest.version === 'string') return manifest.version;
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

function registryCandidates(configRegistry, env = process.env) {
  const fromEnv = env.npm_config_registry || env.NPM_CONFIG_REGISTRY || '';
  const configured = (configRegistry || fromEnv || '').replace(/\/+$/, '');
  const defaults = ['https://registry.npmjs.org', 'https://registry.npmmirror.com'];
  const seen = new Set();
  const result = [];
  for (const registry of [configured, ...defaults]) {
    if (!registry || seen.has(registry)) continue;
    seen.add(registry);
    result.push(registry);
  }
  return result;
}

function repositoryUrl(repository) {
  if (!repository) return null;
  if (typeof repository === 'string') return repository;
  if (typeof repository === 'object' && typeof repository.url === 'string') return repository.url;
  return null;
}

function releaseNotesUrl(repository, version) {
  const url = repositoryUrl(repository);
  if (!url || !version) return null;
  const github = /github\.com[/:]([^/]+\/[^/.]+?)(?:\.git)?$/i.exec(url);
  if (!github) return null;
  return `https://github.com/${github[1]}/releases/tag/v${String(version).replace(/^v/, '')}`;
}

/** Fetch the latest version plus the release metadata shown in the web UI. */
export async function fetchReleaseInfo(packageName, configRegistry = '', options = {}) {
  const { env = process.env, timeoutMs = REQUEST_TIMEOUT_MS } = options;
  const encoded = packageName.replace('/', '%2F');
  let lastError = null;
  for (const registry of registryCandidates(configRegistry, env)) {
    const fullUrl = `${registry}/${encoded}`;
    try {
      const response = await fetch(fullUrl, {
        headers: {
          accept: 'application/json',
          'user-agent': `${name}/0.2.0 (+https://github.com/deepseek-ai/deepseek-harness)`,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        lastError = new Error(`${registry} responded ${response.status}`);
        continue;
      }
      const payload = await response.json();
      const latest = payload && payload['dist-tags'] && payload['dist-tags'].latest;
      if (!isVersionLike(latest)) {
        lastError = new Error(`${registry} returned no usable latest dist-tag`);
        continue;
      }
      const versionInfo = payload && payload.versions && payload.versions[latest] ? payload.versions[latest] : {};
      const repository = payload.repository || versionInfo.repository || null;
      return {
        version: latest,
        registry,
        publishedAt: payload.time && payload.time[latest] ? payload.time[latest] : null,
        description: payload.description || versionInfo.description || '',
        homepage: payload.homepage || versionInfo.homepage || '',
        repository,
        releaseNotesUrl: releaseNotesUrl(repository, latest),
        distTags: payload['dist-tags'] || {},
      };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }
  throw lastError ?? new Error('no registry configured');
}

// Backward-compatible alias used by older tests/callers.
export async function fetchLatestVersion(packageName, configRegistry = '', options = {}) {
  const info = await fetchReleaseInfo(packageName, configRegistry, options);
  return { version: info.version, registry: info.registry };
}

/* ----------------------------------------------------------------- launcher */

export async function ensureLauncher(config, options = {}) {
  if (config.installLauncher === false) {
    return { installed: false, path: null, reason: 'disabled by config' };
  }
  const binDir = config.binDir || join(homedir(), '.local', 'bin');
  const launcherName = config.launcherName || DEFAULT_LAUNCHER_NAME;
  const target = join(binDir, launcherName);
  const desired = launcherScript({ ...defaultSettings(), ...config });
  try {
    await mkdir(binDir, { recursive: true });
    const existing = await readFile(target, 'utf8').catch((error) => {
      if (error && error.code === 'ENOENT') return null;
      throw error;
    });
    if (existing !== null) {
      if (!existing.includes(WRAPPER_MARKER)) {
        return { installed: false, path: target, reason: `existing ${launcherName} file is not plugin-owned` };
      }
      if (existing === desired) return { installed: true, path: target, reason: 'unchanged' };
    }
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmp, desired, { mode: 0o755 });
    await chmod(tmp, 0o755);
    await rename(tmp, target);
    return { installed: true, path: target, reason: existing === null ? 'created' : 'updated' };
  } catch (error) {
    return { installed: false, path: target, reason: String((error && error.message) || error) };
  }
}


/** Quote a value for safe embedding in a generated /bin/sh script. */
function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\"'"\\"'`)}'`;
}

/** Build the detached update + restart script. */
export function updateRestartScript(config, port, logPath) {
  const packageName = config.packageName || DEFAULT_PACKAGE_NAME;
  const version = config.updateVersion || 'latest';
  const profile = config.launchProfile || DEFAULT_LAUNCH_PROFILE;
  const launcherName = config.launcherName || DEFAULT_LAUNCHER_NAME;
  const home = homedir();
  const nodeBin = dirname(process.execPath);
  const dshHomeDir = dshHome();
  const npmCache = join(dshHomeDir, '.npm-cache');
  const dshBin = join(dshHomeDir, 'profiles', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js');
  const launcherPath = join(config.binDir || join(home, '.local', 'bin'), launcherName);
  const log = shellQuote(logPath);
  return `#!/bin/bash
set -u
exec >>${log} 2>&1
export PATH="${nodeBin}:${home}/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
export NPM_CONFIG_CACHE="${npmCache}"
export npm_config_cache="${npmCache}"
mkdir -p "${npmCache}" 2>/dev/null || true
echo "=== dsh-deepseek-launcher update begin $(date '+%F %T') ==="
echo "package: ${packageName}@${version}"
echo "target port: ${String(port)}"
npm install -g "${packageName}@${version}" || { echo "!! npm install failed"; exit 1; }
LSOF="$(command -v lsof || echo /usr/sbin/lsof)"
OLD_PID="$("$LSOF" -ti tcp:${String(port)} -sTCP:LISTEN 2>/dev/null | head -1)"
if [ -n "$OLD_PID" ]; then
  echo "stop old pid $OLD_PID"
  /bin/kill -TERM "$OLD_PID" 2>/dev/null || true
  for _ in $(/usr/bin/seq 1 40); do
    /bin/kill -0 "$OLD_PID" 2>/dev/null || { echo "old pid exited"; break; }
    /bin/sleep 0.5
  done
  if /bin/kill -0 "$OLD_PID" 2>/dev/null; then
    /bin/kill -9 "$OLD_PID" 2>/dev/null || true
    /bin/sleep 1
  fi
fi
for _ in $(/usr/bin/seq 1 30); do
  if ! "$LSOF" -nP -iTCP:${String(port)} -sTCP:LISTEN >/dev/null 2>&1; then echo "port ${String(port)} released"; break; fi
  /bin/sleep 0.5
done
if [ -x "${launcherPath}" ]; then
  echo "restart via launcher ${launcherName}"
  exec "${launcherPath}"
fi
if [ -f "${dshBin}" ]; then
  echo "restart via profile dsh CLI"
  exec node "${dshBin}" --profile "${profile}"
fi
echo "restart via npx fallback"
exec npx --yes ${packageName} --profile "${profile}"
`;
}

/** Spawn the update + restart script detached; the web process can exit safely. */
export function launchUpdateAndRestart(config, port, logPath) {
  const script = updateRestartScript(config, port, logPath);
  const child = spawn('/bin/bash', ['-lc', script], {
    detached: true,
    stdio: 'ignore',
    env: process.env,
  });
  child.unref();
  return {
    started: true,
    pid: child.pid,
    logPath,
    command: `npm install -g ${config.packageName || DEFAULT_PACKAGE_NAME}@${config.updateVersion || 'latest'}`,
  };
}

/** Remove a previous launcher only when it is plugin-owned (marker match). */
export async function removeOwnedLauncher(config, previousName) {
  const binDir = config.binDir || join(homedir(), '.local', 'bin');
  const launcherName = previousName || config.launcherName;
  const target = join(binDir, launcherName);
  try {
    const existing = await readFile(target, 'utf8');
    if (existing.includes(WRAPPER_MARKER)) {
      await rm(target, { force: true });
      return { removed: true, path: target };
    }
    return { removed: false, path: target, reason: 'not plugin-owned' };
  } catch (error) {
    if (error && error.code === 'ENOENT') return { removed: false, path: target, reason: 'absent' };
    return { removed: false, path: target, reason: String((error && error.message) || error) };
  }
}

/* -------------------------------------------------------------- plugin body */

export function apply(ctx, patchConfig = {}) {
  const log = typeof ctx.logger === 'function' ? ctx.logger(name) : console;
  const dir = stateDir();
  const stateFile = join(dir, STATE_FILE);
  const settingsFile = join(dir, SETTINGS_FILE);

  const stored = readJsonSync(settingsFile) || {};
  const initial = normalizeSettings({ ...patchConfig, ...stored });
  let runtime = {
    config: initial.config,
    currentVersion: resolveInstalledVersion(initial.config.packageName),
  };
  let previousLauncher = null;
  let launcher = { installed: false, path: null, reason: 'pending' };
  let refreshing = null;
  let timer = null;

  const warn = (message, error) => {
    const detail = error ? String((error && error.message) || error) : message;
    if (log && typeof log.warn === 'function') log.warn('%s %s', name, detail);
  };

  async function syncLauncher() {
    const config = runtime.config;
    const binDir = config.binDir || join(homedir(), '.local', 'bin');
    if (previousLauncher
      && (previousLauncher.name !== config.launcherName || previousLauncher.binDir !== binDir)) {
      await removeOwnedLauncher({ ...config, binDir: previousLauncher.binDir }, previousLauncher.name);
    }
    previousLauncher = { name: config.launcherName, binDir };
    if (config.installLauncher !== true) {
      await removeOwnedLauncher(config, config.launcherName);
      launcher = { installed: false, path: join(binDir, config.launcherName), reason: 'disabled by config' };
      return launcher;
    }
    launcher = await ensureLauncher(config);
    return launcher;
  }

  async function refresh(force = false) {
    if (refreshing) return refreshing;
    refreshing = (async () => {
      const state = await loadState(stateFile);
      state.currentVersion = runtime.currentVersion;
      const cached = typeof state.checkedAt === 'number'
        && Date.now() - state.checkedAt < runtime.config.checkIntervalMs
        && (state.latestVersion !== null || state.lastError !== null);
      if (!force && cached) return state;
      try {
        const info = await fetchReleaseInfo(runtime.config.packageName, runtime.config.registry);
        state.releaseInfo = info;
        state.latestVersion = info.version;
        state.registry = info.registry;
        state.lastError = null;
        state.updateAvailable = runtime.currentVersion !== null
          && compareVersions(info.version, runtime.currentVersion) > 0;
        if (state.dismissedVersion !== null && state.dismissedVersion !== info.version) {
          state.dismissedVersion = null;
        }
      } catch (error) {
        state.lastError = String((error && error.message) || error);
        state.updateAvailable = false;
      }
      state.checkedAt = Date.now();
      await saveState(stateFile, state);
      return state;
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  async function dismiss(version) {
    const state = await refresh();
    if (isVersionLike(version)) {
      state.dismissedVersion = String(version).trim().replace(/^v/, '');
      await saveState(stateFile, state);
    }
    return state;
  }

  function status(state = {}) {
    const release = state.releaseInfo || {};
    const latestVersion = release.version || state.latestVersion || null;
    const currentVersion = state.currentVersion ?? runtime.currentVersion;
    return {
      currentVersion,
      latestVersion,
      updateAvailable: state.updateAvailable === true,
      showUpdate: state.updateAvailable === true && latestVersion !== state.dismissedVersion,
      dismissedVersion: state.dismissedVersion ?? null,
      checkedAt: state.checkedAt ?? null,
      registry: state.registry ?? release.registry ?? null,
      lastError: state.lastError ?? null,
      updateCommand: latestVersion
        ? `npm install -g ${runtime.config.packageName}@${latestVersion}`
        : `npm install -g ${runtime.config.packageName}@latest`,
      restartCommand: runtime.config.launcherName,
      launcher,
      updateInfo: {
        currentVersion,
        latestVersion,
        publishedAt: release.publishedAt ?? null,
        description: release.description ?? '',
        homepage: release.homepage ?? '',
        releaseNotesUrl: release.releaseNotesUrl ?? null,
        repository: repositoryUrl(release.repository),
        distTags: release.distTags ?? {},
      },
    };
  }

  function scheduleTimer() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    timer = setInterval(() => {
      void refresh().catch((error) => warn('scheduled update check failed', error));
    }, runtime.config.checkIntervalMs);
    if (typeof timer.unref === 'function') timer.unref();
  }

  async function applySettings(input) {
    const previousConfig = runtime.config;
    const normalized = normalizeSettings({ ...previousConfig, ...input });
    if (normalized.errors.length > 0) {
      throw new Error(normalized.errors.join('; '));
    }
    const persisted = {};
    for (const key of SETTING_KEYS) {
      if (input && Object.prototype.hasOwnProperty.call(input, key)) persisted[key] = input[key];
    }
    await mkdir(dir, { recursive: true });
    await writeJsonAtomic(settingsFile, persisted);
    runtime.config = normalized.config;
    runtime.currentVersion = resolveInstalledVersion(runtime.config.packageName);
    launcher = await syncLauncher();
    if (previousConfig.checkIntervalMs !== runtime.config.checkIntervalMs) scheduleTimer();
    const state = await refresh(true);
    return { config: runtime.config, launcher, status: status(state) };
  }

  // Never block boot.
  void syncLauncher()
    .then((result) => {
      launcher = result;
      if (!result.installed) warn(result.reason);
    })
    .catch((error) => {
      launcher = { installed: false, path: null, reason: String((error && error.message) || error) };
      warn('launcher install failed', error);
    });

  scheduleTimer();
  ctx.effect(() => () => {
    if (timer) clearInterval(timer);
  });

  void refresh().then((state) => {
    log.info('%s update check: current %s, latest %s, update %s',
      name,
      state.currentVersion ?? 'unknown',
      state.latestVersion ?? 'unknown',
      state.updateAvailable ? 'available' : 'not available');
  }).catch((error) => warn('update check failed', error));

  // Browser routes are optional and mount only on the web surface.
  ctx.inject(['webServer'], (webCtx) => {
    const ws = webCtx.webServer;
    const send = (res, code, value) => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    const readBody = async (req) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(String(chunk));
      try {
        return JSON.parse(chunks.join('') || '{}');
      } catch {
        return {};
      }
    };

    ws.register({
      kind: 'exact',
      path: '/api-deepseek-launcher/status',
      handler: async (req, res) => {
        try {
          const state = await refresh();
          send(res, 200, { ok: true, status: status(state) });
        } catch (error) {
          send(res, 200, { ok: false, error: String((error && error.message) || error) });
        }
      },
    });

    ws.register({
      kind: 'exact',
      path: '/api-deepseek-launcher/refresh',
      handler: async (req, res) => {
        try {
          const state = await refresh(true);
          send(res, 200, { ok: true, status: status(state) });
        } catch (error) {
          send(res, 200, { ok: false, error: String((error && error.message) || error) });
        }
      },
    });

    ws.register({
      kind: 'exact',
      path: '/api-deepseek-launcher/dismiss',
      handler: async (req, res) => {
        try {
          const body = await readBody(req);
          const state = await dismiss(body && body.version);
          send(res, 200, { ok: true, status: status(state) });
        } catch (error) {
          send(res, 200, { ok: false, error: String((error && error.message) || error) });
        }
      },
    });


    ws.register({
      kind: 'exact',
      path: '/api-deepseek-launcher/update-and-restart',
      handler: async (req, res) => {
        try {
          const state = await refresh();
          if (!state.updateAvailable || !state.latestVersion) {
            send(res, 409, { ok: false, error: 'no update available' });
            return;
          }
          const body = await readBody(req);
          if (!body || body.confirm !== true) {
            send(res, 409, { ok: false, error: 'confirmation required' });
            return;
          }
          const task = launchUpdateAndRestart(
            { ...runtime.config, updateVersion: state.latestVersion },
            ws.port,
            join(dir, 'update.log'),
          );
          send(res, 200, { ok: true, task });
        } catch (error) {
          send(res, 500, { ok: false, error: String((error && error.message) || error) });
        }
      },
    });

    ws.register({
      kind: 'exact',
      path: '/api-deepseek-launcher/settings',
      handler: async (req, res) => {
        try {
          if (String(req.method || 'GET').toUpperCase() === 'POST') {
            const body = await readBody(req);
            const result = await applySettings(body && body.settings ? body.settings : body);
            send(res, 200, { ok: true, config: result.config, launcher: result.launcher, status: result.status });
            return;
          }
          send(res, 200, { ok: true, config: runtime.config, launcher });
        } catch (error) {
          send(res, 400, { ok: false, error: String((error && error.message) || error) });
        }
      },
    });
  });
}
