import type { Context } from '@deepseek-ai/cordis';

export interface LauncherSettings {
  checkIntervalMs: number;
  packageName: string;
  registry: string;
  installLauncher: boolean;
  launcherName: string;
  binDir: string;
  launchProfile: string;
}

export interface ReleaseInfo {
  version: string;
  registry: string;
  publishedAt: string | null;
  description: string;
  homepage: string;
  repository: string | null;
  releaseNotesUrl: string | null;
  distTags: Record<string, string>;
}

export const name: 'deepseek-launcher';
export const Config: unknown;

export function normalizeSettings(
  input?: Partial<LauncherSettings>,
  base?: LauncherSettings,
): { config: LauncherSettings; errors: string[] };

export function compareVersions(left: string, right: string): -1 | 0 | 1;
export function resolveInstalledVersion(
  packageName: string,
  fromUrl?: string,
  env?: NodeJS.ProcessEnv,
): string | null;

export function fetchReleaseInfo(
  packageName: string,
  configRegistry?: string,
  options?: { env?: NodeJS.ProcessEnv; timeoutMs?: number },
): Promise<ReleaseInfo>;

export function fetchLatestVersion(
  packageName: string,
  configRegistry?: string,
  options?: { env?: NodeJS.ProcessEnv; timeoutMs?: number },
): Promise<{ version: string; registry: string }>;

export function ensureLauncher(
  config: Partial<LauncherSettings>,
  options?: { env?: NodeJS.ProcessEnv },
): Promise<{ installed: boolean; path: string | null; reason: string }>;

export function removeOwnedLauncher(
  config: Partial<LauncherSettings>,
  previousName?: string,
): Promise<{ removed: boolean; path: string; reason?: string }>;

export function apply(ctx: Context, config?: Partial<LauncherSettings>): void;
