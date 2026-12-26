/**
 * MODX Safe Update Checker (GitHub Releases)
 *
 * Security guarantees:
 * - Strictly validates `owner/repo` slug format before querying api.github.com.
 * - Accepts download links ONLY from `https://github.com` or `https://objects.githubusercontent.com`.
 * - NEVER downloads or installs unverified binaries automatically.
 * - Explicitly notes that user modpacks, worlds, preferences, and caches stay preserved.
 */

export interface ReleaseAssetInfo {
  name: string;
  sizeBytes: number;
  downloadUrl: string;
  platform: 'windows' | 'android' | 'other';
}

export interface AppUpdateCheckResult {
  status: 'up-to-date' | 'update-available' | 'not-configured' | 'error';
  currentVersion: string;
  latestVersion?: string;
  releaseUrl?: string;
  releaseNotes?: string;
  publishedAt?: string;
  assets: ReleaseAssetInfo[];
  preservesUserData: true;
  autoInstallEnabled: false;
  message: string;
}

const REPO_SLUG_REGEX = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;
const ALLOWED_RELEASE_HOSTS = new Set(['github.com', 'objects.githubusercontent.com']);

export function isValidGitHubRepoSlug(repo?: string | null): repo is string {
  if (!repo) return false;
  const trimmed = repo.trim();
  if (!REPO_SLUG_REGEX.test(trimmed)) return false;
  if (trimmed.includes('..') || trimmed.endsWith('.')) return false;
  return true;
}

export function isSafeGitHubReleaseUrl(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return ALLOWED_RELEASE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function parseSemverTuple(raw: string): [number, number, number] | null {
  const cleaned = raw.trim().replace(/^v/i, '').split(/[-+]/)[0];
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(cleaned);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/**
 * Returns positive if `a > b`, negative if `a < b`, 0 if equal (or unparseable).
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemverTuple(a);
  const pb = parseSemverTuple(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

function detectAssetPlatform(fileName: string): 'windows' | 'android' | 'other' {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.msi') || lower.endsWith('.exe')) return 'windows';
  if (lower.endsWith('.apk')) return 'android';
  return 'other';
}

export function parseGitHubReleasePayload(
  raw: unknown,
  currentVersion: string
): AppUpdateCheckResult {
  if (!raw || typeof raw !== 'object') {
    return {
      status: 'error',
      currentVersion,
      assets: [],
      preservesUserData: true,
      autoInstallEnabled: false,
      message: 'Received an unexpected response format from GitHub Releases.',
    };
  }

  const obj = raw as {
    tag_name?: unknown;
    html_url?: unknown;
    body?: unknown;
    published_at?: unknown;
    assets?: Array<{ name?: unknown; size?: unknown; browser_download_url?: unknown }>;
  };

  const tag = typeof obj.tag_name === 'string' ? obj.tag_name.trim() : '';
  const releaseUrl =
    typeof obj.html_url === 'string' && isSafeGitHubReleaseUrl(obj.html_url)
      ? obj.html_url
      : undefined;

  if (!tag) {
    return {
      status: 'error',
      currentVersion,
      assets: [],
      preservesUserData: true,
      autoInstallEnabled: false,
      message: 'Latest release tag is missing.',
    };
  }

  const assets: ReleaseAssetInfo[] = [];
  if (Array.isArray(obj.assets)) {
    for (const item of obj.assets) {
      if (!item || typeof item !== 'object') continue;
      const name = typeof item.name === 'string' ? item.name.slice(0, 120) : '';
      const url = typeof item.browser_download_url === 'string' ? item.browser_download_url : '';
      if (!name || !isSafeGitHubReleaseUrl(url)) continue;
      assets.push({
        name,
        sizeBytes: typeof item.size === 'number' && Number.isFinite(item.size) ? item.size : 0,
        downloadUrl: url,
        platform: detectAssetPlatform(name),
      });
    }
  }

  const cmp = compareSemver(tag, currentVersion);
  const notes =
    typeof obj.body === 'string' ? obj.body.slice(0, 1200) : undefined;
  const publishedAt =
    typeof obj.published_at === 'string' ? obj.published_at : undefined;

  if (cmp > 0) {
    return {
      status: 'update-available',
      currentVersion,
      latestVersion: tag,
      releaseUrl,
      releaseNotes: notes,
      publishedAt,
      assets,
      preservesUserData: true,
      autoInstallEnabled: false,
      message: `Update available: ${tag} (current: v${currentVersion.replace(/^v/i, '')}). Review and download manually — modpacks, worlds, preferences, and caches stay preserved.`,
    };
  }

  return {
    status: 'up-to-date',
    currentVersion,
    latestVersion: tag,
    releaseUrl,
    releaseNotes: notes,
    publishedAt,
    assets,
    preservesUserData: true,
    autoInstallEnabled: false,
    message: `You are up to date (current: v${currentVersion.replace(/^v/i, '')}, latest release: ${tag}).`,
  };
}

export async function checkForAppUpdates(
  repoSlug: string | undefined | null,
  currentVersion: string,
  fetchFn: typeof fetch = fetch
): Promise<AppUpdateCheckResult> {
  if (!isValidGitHubRepoSlug(repoSlug)) {
    return {
      status: 'not-configured',
      currentVersion,
      assets: [],
      preservesUserData: true,
      autoInstallEnabled: false,
      message: 'Enter a valid GitHub repository (owner/repo) to check official releases.',
    };
  }

  try {
    const endpoint = `https://api.github.com/repos/${repoSlug.trim()}/releases/latest`;
    const res = await fetchFn(endpoint, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (res.status === 404) {
      return {
        status: 'error',
        currentVersion,
        assets: [],
        preservesUserData: true,
        autoInstallEnabled: false,
        message: 'No published GitHub release was found yet for that repository.',
      };
    }
    if (!res.ok) {
      return {
        status: 'error',
        currentVersion,
        assets: [],
        preservesUserData: true,
        autoInstallEnabled: false,
        message: `GitHub Releases returned HTTP ${res.status}.`,
      };
    }
    const json = await res.json();
    return parseGitHubReleasePayload(json, currentVersion);
  } catch {
    return {
      status: 'error',
      currentVersion,
      assets: [],
      preservesUserData: true,
      autoInstallEnabled: false,
      message: 'Could not reach GitHub Releases right now. Check your internet connection and retry.',
    };
  }
}
