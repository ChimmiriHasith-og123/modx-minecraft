/**
 * MODX Connect — shared protocol, launcher capability registry,
 * join code codec, Java compatibility helper, and update diff logic.
 *
 * Security guarantees:
 * - Deep links strictly validate scheme, action allowlist, safe identifiers,
 *   and HTTPS allowlisted manifest origins.
 * - Shareable multiplayer join codes never store credentials, tokens, or local paths.
 * - Launcher capability registry reflects verified documented capabilities only.
 */

import type { ModLoader, PackModEntry } from './schemas.ts';

export const MODX_CONNECT_PROTOCOL = 'modx' as const;
export const MODX_CONNECT_MAX_URL_LENGTH = 4096;

export type ConnectAction =
  | 'play-solo'
  | 'play-friends'
  | 'install'
  | 'update'
  | 'repair';

export const MODX_CONNECT_ACTIONS: ReadonlyArray<ConnectAction> = [
  'play-solo',
  'play-friends',
  'install',
  'update',
  'repair',
];

const ALLOWED_MANIFEST_HOSTS = new Set([
  'cdn.modrinth.com',
  'edge.forgecdn.net',
  'mediafilez.forgecdn.net',
  'github.com',
  'objects.githubusercontent.com',
]);

export interface ConnectDeepLinkPayload {
  action: ConnectAction;
  projectId: string;
  name: string;
  minecraftVersion: string;
  loader: ModLoader;
  loaderVersion?: string;
  serverAddress?: string;
  manifestUrl?: string;
}

export interface ParsedConnectDeepLink extends ConnectDeepLinkPayload {
  rawUrl: string;
}

/**
 * Strips whitespace/protocols and validates a Minecraft server host[:port] string.
 * Rejects embedded credentials, paths, query strings, and shell metacharacters.
 */
export function sanitizeServerAddress(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 253) return undefined;
  if (trimmed.includes('://') || trimmed.includes('@') || trimmed.includes('/') || trimmed.includes('?') || trimmed.includes('#')) {
    return undefined;
  }
  // Allow hostnames, IPv4, optional :port (1..65535), or bracketed IPv6 with optional :port
  const ipv4OrHost = /^[a-zA-Z0-9.-]+(?::([1-9][0-9]{0,4}))?$/;
  const ipv6 = /^\[[0-9a-fA-F:]+\](?::([1-9][0-9]{0,4}))?$/;
  const match = ipv4OrHost.exec(trimmed) ?? ipv6.exec(trimmed);
  if (!match) return undefined;
  if (match[1]) {
    const port = Number(match[1]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return undefined;
  }
  if (trimmed.startsWith('.') || trimmed.includes('..')) return undefined;
  return trimmed;
}

function isSafeToken(value: string, maxLen = 128): boolean {
  return value.length > 0 && value.length <= maxLen && /^[a-zA-Z0-9._+-]+$/.test(value);
}

function isAllowedManifestUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return ALLOWED_MANIFEST_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function buildModxConnectDeepLink(payload: ConnectDeepLinkPayload): string {
  if (!MODX_CONNECT_ACTIONS.includes(payload.action)) {
    throw new Error(`Unsupported MODX Connect action: ${payload.action}`);
  }
  const safeId = isSafeToken(payload.projectId, 128)
    ? payload.projectId
    : payload.projectId.replace(/[^a-zA-Z0-9._+-]/g, '-').slice(0, 128) || 'pack';
  const safeMc = isSafeToken(payload.minecraftVersion, 48) ? payload.minecraftVersion : 'unknown';

  const params = new URLSearchParams();
  params.set('id', safeId);
  params.set('name', payload.name.replace(/[\r\n\0]/g, ' ').trim().slice(0, 100) || 'MODX Pack');
  params.set('mc', safeMc);
  params.set('loader', payload.loader);
  if (payload.loaderVersion && isSafeToken(payload.loaderVersion, 48)) {
    params.set('lv', payload.loaderVersion);
  }
  const safeServer = sanitizeServerAddress(payload.serverAddress);
  if (safeServer) {
    params.set('server', safeServer);
  }
  if (payload.manifestUrl && isAllowedManifestUrl(payload.manifestUrl)) {
    params.set('manifest', payload.manifestUrl);
  }

  const uri = `${MODX_CONNECT_PROTOCOL}://connect/${payload.action}?${params.toString()}`;
  if (uri.length > MODX_CONNECT_MAX_URL_LENGTH) {
    throw new Error('Generated MODX Connect deep link exceeds safety length limit.');
  }
  return uri;
}

export function parseAndValidateDeepLink(rawUrl: string): {
  ok: true;
  data: ParsedConnectDeepLink;
} | {
  ok: false;
  error: string;
} {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { ok: false, error: 'Deep link URL is empty.' };
  }
  if (rawUrl.length > MODX_CONNECT_MAX_URL_LENGTH) {
    return { ok: false, error: 'Deep link URL exceeds maximum safe length.' };
  }
  if (/[\x00-\x1f\x7f]/.test(rawUrl)) {
    return { ok: false, error: 'Deep link contains invalid control characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: 'Malformed deep link URL.' };
  }

  if (parsed.protocol !== `${MODX_CONNECT_PROTOCOL}:`) {
    return { ok: false, error: `Unsupported protocol scheme "${parsed.protocol}". Expected "modx:".` };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Deep links cannot contain embedded credentials.' };
  }
  if (parsed.hostname.toLowerCase() !== 'connect') {
    return { ok: false, error: 'Deep link host must be "connect".' };
  }

  const actionRaw = parsed.pathname.replace(/^\/+|\/+$/g, '') as ConnectAction;
  if (!MODX_CONNECT_ACTIONS.includes(actionRaw)) {
    return { ok: false, error: `Unsupported MODX Connect action "${actionRaw}".` };
  }

  const projectId = parsed.searchParams.get('id')?.trim() ?? '';
  if (!isSafeToken(projectId, 128)) {
    return { ok: false, error: 'Deep link is missing a valid project ID.' };
  }

  const minecraftVersion = parsed.searchParams.get('mc')?.trim() ?? '';
  if (!isSafeToken(minecraftVersion, 48)) {
    return { ok: false, error: 'Deep link is missing a valid Minecraft version.' };
  }

  const loaderRaw = parsed.searchParams.get('loader')?.trim().toLowerCase() ?? '';
  if (!['fabric', 'forge', 'neoforge', 'quilt'].includes(loaderRaw)) {
    return { ok: false, error: `Unsupported loader "${loaderRaw}" in deep link.` };
  }

  const loaderVersionRaw = parsed.searchParams.get('lv')?.trim();
  if (loaderVersionRaw && !isSafeToken(loaderVersionRaw, 48)) {
    return { ok: false, error: 'Invalid loader version in deep link.' };
  }

  const serverRaw = parsed.searchParams.get('server');
  let serverAddress: string | undefined;
  if (serverRaw) {
    const clean = sanitizeServerAddress(serverRaw);
    if (!clean) {
      return { ok: false, error: 'Invalid or unsafe server address in deep link.' };
    }
    serverAddress = clean;
  }

  const manifestRaw = parsed.searchParams.get('manifest');
  let manifestUrl: string | undefined;
  if (manifestRaw) {
    if (!isAllowedManifestUrl(manifestRaw)) {
      return { ok: false, error: 'Manifest URL must be HTTPS on an authorized distribution host.' };
    }
    manifestUrl = manifestRaw;
  }

  const name = (parsed.searchParams.get('name') ?? projectId).trim().slice(0, 100) || projectId;

  return {
    ok: true,
    data: {
      rawUrl,
      action: actionRaw,
      projectId,
      name,
      minecraftVersion,
      loader: loaderRaw as ModLoader,
      loaderVersion: loaderVersionRaw || undefined,
      serverAddress,
      manifestUrl,
    },
  };
}

export interface MultiplayerJoinPayload {
  packName: string;
  minecraftVersion: string;
  loader: ModLoader;
  loaderVersion?: string;
  serverAddress?: string;
  modCount: number;
  projectId: string;
  generatedAt: string;
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64url: string): string {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

/**
 * Encodes a credential-free multiplayer join code prefixed with MODX1-.
 * Hosting passwords, API keys, emails, and filesystem paths are NEVER included.
 */
export function encodeMultiplayerJoinCode(payload: {
  packName: string;
  projectId: string;
  minecraftVersion: string;
  loader: ModLoader;
  loaderVersion?: string;
  serverAddress?: string;
  modCount: number;
}): string {
  const clean: MultiplayerJoinPayload = {
    packName: payload.packName.replace(/[\r\n\0]/g, ' ').trim().slice(0, 80) || 'MODX Pack',
    projectId: payload.projectId.replace(/[^a-zA-Z0-9._+-]/g, '-').slice(0, 64) || 'pack',
    minecraftVersion: payload.minecraftVersion.slice(0, 32),
    loader: payload.loader,
    loaderVersion: payload.loaderVersion?.slice(0, 32),
    serverAddress: sanitizeServerAddress(payload.serverAddress),
    modCount: Math.max(0, Math.floor(payload.modCount)),
    generatedAt: new Date().toISOString().slice(0, 10),
  };
  return `MODX1-${toBase64Url(JSON.stringify(clean))}`;
}

export function decodeMultiplayerJoinCode(rawCode: string): {
  ok: true;
  payload: MultiplayerJoinPayload;
} | {
  ok: false;
  error: string;
} {
  const trimmed = rawCode.trim();
  if (!trimmed.startsWith('MODX1-')) {
    return { ok: false, error: 'Join code must start with "MODX1-".' };
  }
  if (trimmed.length > 2048) {
    return { ok: false, error: 'Join code exceeds safe length limit.' };
  }
  try {
    const decoded = JSON.parse(fromBase64Url(trimmed.slice(6))) as Partial<MultiplayerJoinPayload>;
    if (!decoded || typeof decoded !== 'object') {
      return { ok: false, error: 'Invalid join code payload.' };
    }
    if (!decoded.packName || !decoded.minecraftVersion || !decoded.loader) {
      return { ok: false, error: 'Join code is missing required project fields.' };
    }
    if (!['fabric', 'forge', 'neoforge', 'quilt'].includes(decoded.loader)) {
      return { ok: false, error: 'Join code specifies an unsupported loader.' };
    }
    const safeServer = decoded.serverAddress ? sanitizeServerAddress(decoded.serverAddress) : undefined;
    if (decoded.serverAddress && !safeServer) {
      return { ok: false, error: 'Join code contains an invalid server address.' };
    }
    return {
      ok: true,
      payload: {
        packName: String(decoded.packName).slice(0, 80),
        projectId: String(decoded.projectId ?? 'pack').slice(0, 64),
        minecraftVersion: String(decoded.minecraftVersion).slice(0, 32),
        loader: decoded.loader,
        loaderVersion: decoded.loaderVersion ? String(decoded.loaderVersion).slice(0, 32) : undefined,
        serverAddress: safeServer,
        modCount: Math.max(0, Number(decoded.modCount) || 0),
        generatedAt: String(decoded.generatedAt ?? ''),
      },
    };
  } catch {
    return { ok: false, error: 'Could not decode join code.' };
  }
}

export type LauncherSupportLevel = 'primary' | 'supported' | 'guided' | 'unsupported';

export interface LauncherCapability {
  id: string;
  name: string;
  supportLevel: LauncherSupportLevel;
  mrpackImport: boolean;
  isolatedInstances: boolean;
  directLaunchCli: boolean;
  directServerJoin: boolean;
  authOwnership: 'launcher-native';
  windowsDefaultPath: string;
  notes: string;
  docsUrl: string;
}

/**
 * Honest documented capability registry for Minecraft launchers.
 * Never claims direct launch or automatic modpack install when undocumented.
 */
export const LAUNCHER_CAPABILITIES: ReadonlyArray<LauncherCapability> = [
  {
    id: 'prism',
    name: 'Prism Launcher',
    supportLevel: 'primary',
    mrpackImport: true,
    isolatedInstances: true,
    directLaunchCli: true,
    directServerJoin: true,
    authOwnership: 'launcher-native',
    windowsDefaultPath: '%APPDATA%\\PrismLauncher\\instances',
    notes: 'Primary MODX Connect target. Supports isolated instance folders, instance.cfg, verified .mrpack imports, and documented CLI flags (-l, --server).',
    docsUrl: 'https://prismlauncher.org/wiki/overview/',
  },
  {
    id: 'modrinth-app',
    name: 'Modrinth App',
    supportLevel: 'supported',
    mrpackImport: true,
    isolatedInstances: true,
    directLaunchCli: false,
    directServerJoin: false,
    authOwnership: 'launcher-native',
    windowsDefaultPath: '%APPDATA%\\ModrinthApp\\profiles',
    notes: 'Supports one-file .mrpack import and isolated profiles. External CLI launching is not guaranteed across updates, so Connect provides guided launch handoff.',
    docsUrl: 'https://modrinth.com/app',
  },
  {
    id: 'curseforge',
    name: 'CurseForge App',
    supportLevel: 'guided',
    mrpackImport: false,
    isolatedInstances: true,
    directLaunchCli: false,
    directServerJoin: false,
    authOwnership: 'launcher-native',
    windowsDefaultPath: '%USERPROFILE%\\curseforge\\minecraft\\Instances',
    notes: 'Uses CurseForge manifest.json ZIP format. Cross-provider Modrinth mods may require manual mapping; respects author distribution permissions.',
    docsUrl: 'https://support.curseforge.com/',
  },
  {
    id: 'atlauncher',
    name: 'ATLauncher',
    supportLevel: 'guided',
    mrpackImport: true,
    isolatedInstances: true,
    directLaunchCli: false,
    directServerJoin: false,
    authOwnership: 'launcher-native',
    windowsDefaultPath: '%APPDATA%\\ATLauncher\\instances',
    notes: 'Supports importing .mrpack files through its UI. Launch directly inside ATLauncher using your Microsoft account.',
    docsUrl: 'https://atlauncher.com/',
  },
  {
    id: 'minecraft-official',
    name: 'Official Minecraft Launcher',
    supportLevel: 'guided',
    mrpackImport: false,
    isolatedInstances: false,
    directLaunchCli: false,
    directServerJoin: false,
    authOwnership: 'launcher-native',
    windowsDefaultPath: '%APPDATA%\\.minecraft',
    notes: 'Does not support direct third-party modpack imports. Export a Manual Install ZIP or use Prism Launcher for safe isolated modded instances.',
    docsUrl: 'https://www.minecraft.net/en-us/download',
  },
];

/**
 * Returns the recommended minimum Java major version for a given Minecraft release.
 */
export function getRequiredJavaMajorVersion(mcVersion: string): number {
  const match = /^1\.(\d+)(?:\.(\d+))?/.exec(mcVersion.trim());
  if (!match) {
    // Handle newer year-based version schemes (e.g., 26.1) or unknown releases
    const firstNum = Number(/^(\d+)/.exec(mcVersion.trim())?.[1] ?? '0');
    if (firstNum >= 25) return 21;
    return 21;
  }
  const minor = Number(match[1]);
  const patch = Number(match[2] ?? '0');
  if (minor > 20 || (minor === 20 && patch >= 5)) return 21;
  if (minor >= 18) return 17;
  if (minor === 17) return 16;
  return 8;
}

export interface ConnectUpdateDiff {
  toAdd: PackModEntry[];
  toRemove: PackModEntry[];
  toUpdate: Array<{ from: PackModEntry; to: PackModEntry }>;
  unchanged: PackModEntry[];
  worldsPreserved: true;
}

/**
 * Computes a deterministic diff between an installed instance's manifest
 * and an updated MODX project manifest. Worlds are always preserved.
 */
export function computeConnectUpdateDiff(
  installed: PackModEntry[],
  target: PackModEntry[]
): ConnectUpdateDiff {
  const installedMap = new Map(installed.filter((m) => m.enabled).map((m) => [m.projectId, m]));
  const targetMap = new Map(target.filter((m) => m.enabled).map((m) => [m.projectId, m]));

  const toAdd: PackModEntry[] = [];
  const toRemove: PackModEntry[] = [];
  const toUpdate: Array<{ from: PackModEntry; to: PackModEntry }> = [];
  const unchanged: PackModEntry[] = [];

  for (const [id, next] of targetMap.entries()) {
    const prev = installedMap.get(id);
    if (!prev) {
      toAdd.push(next);
    } else if (prev.versionId !== next.versionId) {
      toUpdate.push({ from: prev, to: next });
    } else {
      unchanged.push(next);
    }
  }

  for (const [id, prev] of installedMap.entries()) {
    if (!targetMap.has(id)) {
      toRemove.push(prev);
    }
  }

  return {
    toAdd,
    toRemove,
    toUpdate,
    unchanged,
    worldsPreserved: true,
  };
}
