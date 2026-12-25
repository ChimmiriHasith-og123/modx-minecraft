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
  | 'repair'
  | 'open-instance';

export const MODX_CONNECT_ACTIONS: ReadonlyArray<ConnectAction> = [
  'play-solo',
  'play-friends',
  'install',
  'update',
  'repair',
  'open-instance',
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

export type LauncherSupportLevel = 'primary' | 'supported' | 'guided' | 'manual-only' | 'unsupported';
export type CapabilityState = 'supported' | 'experimental' | 'manual-only' | 'unavailable';
export type LauncherPlatform = 'windows' | 'android' | 'cross-platform';

export interface LauncherCapability {
  id: string;
  name: string;
  platform: LauncherPlatform;
  supportLevel: LauncherSupportLevel;
  detection: 'auto-detected' | 'manual-path' | 'not-applicable';
  supportedLoaders: ReadonlyArray<ModLoader>;
  supportedMcVersions: string;
  mrpackImport: boolean;
  isolatedInstances: boolean;
  directLaunchCli: boolean;
  directServerJoin: boolean;
  instanceCreation: CapabilityState;
  automatedInstall: CapabilityState;
  automatedLaunch: CapabilityState;
  multiplayerConfig: CapabilityState;
  updateRepair: CapabilityState;
  manualFallback: 'mrpack' | 'manual-zip' | 'curseforge-zip';
  verificationStatus: 'documented-untested-on-windows' | 'documented-android-guidance' | 'manual-only';
  authOwnership: 'launcher-native';
  windowsDefaultPath: string;
  androidPathNote?: string;
  notes: string;
  docsUrl: string;
}

/**
 * Honest documented capability registry for Minecraft launchers.
 * Never claims direct launch, automatic install, or native runtime verification when unconfirmed.
 */
export const LAUNCHER_CAPABILITIES: ReadonlyArray<LauncherCapability> = [
  {
    id: 'sklauncher',
    name: 'SKlauncher',
    platform: 'windows',
    supportLevel: 'guided',
    detection: 'manual-path',
    supportedLoaders: ['fabric', 'forge', 'neoforge', 'quilt'],
    supportedMcVersions: '1.8 – latest Java releases (depends on loader)',
    mrpackImport: false,
    isolatedInstances: true,
    directLaunchCli: false,
    directServerJoin: false,
    instanceCreation: 'experimental',
    automatedInstall: 'experimental',
    automatedLaunch: 'manual-only',
    multiplayerConfig: 'manual-only',
    updateRepair: 'experimental',
    manualFallback: 'manual-zip',
    verificationStatus: 'documented-untested-on-windows',
    authOwnership: 'launcher-native',
    windowsDefaultPath: '%APPDATA%\\.minecraft (or custom game directory per installation)',
    notes: 'Creator primary Windows target. No documented public CLI launch flags are assumed; MODX Connect can prepare an approved custom game directory or provide a guided manual checklist while SKlauncher owns launch and sign-in.',
    docsUrl: 'https://skmedix.pl/',
  },
  {
    id: 'prism',
    name: 'Prism Launcher',
    platform: 'cross-platform',
    supportLevel: 'primary',
    detection: 'auto-detected',
    supportedLoaders: ['fabric', 'forge', 'neoforge', 'quilt'],
    supportedMcVersions: 'All Java releases supported by Prism',
    mrpackImport: true,
    isolatedInstances: true,
    directLaunchCli: true,
    directServerJoin: true,
    instanceCreation: 'supported',
    automatedInstall: 'supported',
    automatedLaunch: 'experimental',
    multiplayerConfig: 'supported',
    updateRepair: 'supported',
    manualFallback: 'mrpack',
    verificationStatus: 'documented-untested-on-windows',
    authOwnership: 'launcher-native',
    windowsDefaultPath: '%APPDATA%\\PrismLauncher\\instances',
    notes: 'Primary MODX Connect integration target. Supports isolated instance folders, instance.cfg, verified .mrpack imports, and documented CLI flags (-l, --server). Native Windows launch test pending.',
    docsUrl: 'https://prismlauncher.org/wiki/overview/',
  },
  {
    id: 'modrinth-app',
    name: 'Modrinth App',
    platform: 'cross-platform',
    supportLevel: 'supported',
    detection: 'auto-detected',
    supportedLoaders: ['fabric', 'forge', 'neoforge', 'quilt'],
    supportedMcVersions: 'All Java releases supported by Modrinth',
    mrpackImport: true,
    isolatedInstances: true,
    directLaunchCli: false,
    directServerJoin: false,
    instanceCreation: 'manual-only',
    automatedInstall: 'manual-only',
    automatedLaunch: 'manual-only',
    multiplayerConfig: 'manual-only',
    updateRepair: 'manual-only',
    manualFallback: 'mrpack',
    verificationStatus: 'manual-only',
    authOwnership: 'launcher-native',
    windowsDefaultPath: '%APPDATA%\\ModrinthApp\\profiles',
    notes: 'Supports one-file .mrpack import and isolated profiles. External CLI launching is not guaranteed across updates, so launch inside Modrinth App.',
    docsUrl: 'https://modrinth.com/app',
  },
  {
    id: 'curseforge',
    name: 'CurseForge App',
    platform: 'cross-platform',
    supportLevel: 'guided',
    detection: 'auto-detected',
    supportedLoaders: ['fabric', 'forge', 'neoforge'],
    supportedMcVersions: 'Depends on CurseForge catalog availability',
    mrpackImport: false,
    isolatedInstances: true,
    directLaunchCli: false,
    directServerJoin: false,
    instanceCreation: 'manual-only',
    automatedInstall: 'manual-only',
    automatedLaunch: 'manual-only',
    multiplayerConfig: 'manual-only',
    updateRepair: 'manual-only',
    manualFallback: 'curseforge-zip',
    verificationStatus: 'manual-only',
    authOwnership: 'launcher-native',
    windowsDefaultPath: '%USERPROFILE%\\curseforge\\minecraft\\Instances',
    notes: 'Uses CurseForge manifest.json ZIP format. Cross-provider Modrinth mods may require manual mapping; respects author distribution permissions.',
    docsUrl: 'https://support.curseforge.com/',
  },
  {
    id: 'atlauncher',
    name: 'ATLauncher',
    platform: 'cross-platform',
    supportLevel: 'guided',
    detection: 'auto-detected',
    supportedLoaders: ['fabric', 'forge', 'neoforge', 'quilt'],
    supportedMcVersions: 'All Java releases supported by ATLauncher',
    mrpackImport: true,
    isolatedInstances: true,
    directLaunchCli: false,
    directServerJoin: false,
    instanceCreation: 'manual-only',
    automatedInstall: 'manual-only',
    automatedLaunch: 'manual-only',
    multiplayerConfig: 'manual-only',
    updateRepair: 'manual-only',
    manualFallback: 'mrpack',
    verificationStatus: 'manual-only',
    authOwnership: 'launcher-native',
    windowsDefaultPath: '%APPDATA%\\ATLauncher\\instances',
    notes: 'Supports importing .mrpack files through its UI. Launch directly inside ATLauncher.',
    docsUrl: 'https://atlauncher.com/',
  },
  {
    id: 'minecraft-official',
    name: 'Official Minecraft Launcher',
    platform: 'cross-platform',
    supportLevel: 'manual-only',
    detection: 'auto-detected',
    supportedLoaders: ['fabric', 'forge', 'neoforge', 'quilt'],
    supportedMcVersions: 'All official Java releases',
    mrpackImport: false,
    isolatedInstances: false,
    directLaunchCli: false,
    directServerJoin: false,
    instanceCreation: 'manual-only',
    automatedInstall: 'manual-only',
    automatedLaunch: 'manual-only',
    multiplayerConfig: 'manual-only',
    updateRepair: 'manual-only',
    manualFallback: 'manual-zip',
    verificationStatus: 'manual-only',
    authOwnership: 'launcher-native',
    windowsDefaultPath: '%APPDATA%\\.minecraft',
    notes: 'Does not support direct third-party modpack imports. Export a Manual Install ZIP and set a custom Game Directory in Installations to keep worlds separated.',
    docsUrl: 'https://www.minecraft.net/en-us/download',
  },
  {
    id: 'pojavlauncher',
    name: 'PojavLauncher',
    platform: 'android',
    supportLevel: 'manual-only',
    detection: 'not-applicable',
    supportedLoaders: ['fabric', 'forge', 'neoforge', 'quilt'],
    supportedMcVersions: 'Depends on Android OpenGL/Java runtime & device RAM',
    mrpackImport: false,
    isolatedInstances: true,
    directLaunchCli: false,
    directServerJoin: false,
    instanceCreation: 'manual-only',
    automatedInstall: 'unavailable',
    automatedLaunch: 'unavailable',
    multiplayerConfig: 'manual-only',
    updateRepair: 'manual-only',
    manualFallback: 'manual-zip',
    verificationStatus: 'documented-android-guidance',
    authOwnership: 'launcher-native',
    windowsDefaultPath: 'N/A (Android only)',
    androidPathNote: 'Scoped storage varies by Android version and build (commonly under app-managed storage inside Android/data/<package>/files/.minecraft or accessible via the launcher’s built-in file picker). Never assume a single universal path.',
    notes: 'Android guidance only. MODX does not claim an Android APK companion exists. Use a lightweight Fabric pack, conservative heap RAM, and follow the in-app manual guide.',
    docsUrl: 'https://pojavlauncherteam.github.io/',
  },
  {
    id: 'mj-launcher',
    name: 'MJ Launcher',
    platform: 'android',
    supportLevel: 'manual-only',
    detection: 'not-applicable',
    supportedLoaders: ['fabric', 'forge', 'neoforge', 'quilt'],
    supportedMcVersions: 'Depends on Android launcher build & Java runtime',
    mrpackImport: false,
    isolatedInstances: true,
    directLaunchCli: false,
    directServerJoin: false,
    instanceCreation: 'manual-only',
    automatedInstall: 'unavailable',
    automatedLaunch: 'unavailable',
    multiplayerConfig: 'manual-only',
    updateRepair: 'manual-only',
    manualFallback: 'manual-zip',
    verificationStatus: 'documented-android-guidance',
    authOwnership: 'launcher-native',
    windowsDefaultPath: 'N/A (Android only)',
    androidPathNote: 'Uses Android scoped storage and launcher-managed instance directories. Open the instance folder through MJ Launcher’s settings or file manager if Android restricts Android/data access.',
    notes: 'Android guidance only. MODX does not assume undocumented import formats or claim automated MJ Launcher launching. Install via Manual Install ZIP and verify Java/renderer settings.',
    docsUrl: 'https://modrinth.com/',
  },
];

export interface ManualInstallGuideOptions {
  platform: 'windows' | 'android';
  launcherId: string;
  target: 'client' | 'server';
  instanceMode: 'new' | 'existing';
}

export interface ManualInstallGuide {
  title: string;
  launcherName: string;
  platform: 'windows' | 'android';
  requiredJavaMajor: number;
  basePathHint: string;
  steps: string[];
  folderTree: string[];
  copyablePaths: Array<{ label: string; value: string }>;
  safetyNotes: string[];
  troubleshooting: string[];
}

/**
 * Generates an honest, tailored step-by-step installation guide from a pack's
 * real metadata and the selected platform/launcher capability record.
 */
export function buildManualInstallGuide(
  pack: {
    name: string;
    minecraftVersion: string;
    loader: ModLoader;
    loaderVersion?: string;
    mods: PackModEntry[];
  },
  opts: ManualInstallGuideOptions
): ManualInstallGuide {
  const cap = LAUNCHER_CAPABILITIES.find((c) => c.id === opts.launcherId) ?? LAUNCHER_CAPABILITIES[0];
  const javaMajor = getRequiredJavaMajorVersion(pack.minecraftVersion);
  const enabledMods = pack.mods.filter((m) => m.enabled);
  const hasResourcePacks = enabledMods.some((m) => m.projectType === 'resourcepack');
  const hasShaders = enabledMods.some((m) => m.projectType === 'shader');
  const hasDatapacks = enabledMods.some((m) => m.projectType === 'datapack');
  const slug = pack.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modx-pack';

  const basePathHint =
    opts.target === 'server'
      ? opts.platform === 'windows'
        ? `C:\\MinecraftServers\\${slug}`
        : `Android device (hosting a Java server directly on Android is not recommended; use a PC or dedicated host)`
      : opts.platform === 'android'
      ? cap.androidPathNote ?? 'Use your launcher’s built-in file manager (Android scoped storage varies by OS version).'
      : cap.id === 'sklauncher'
      ? `%APPDATA%\\MODX-Instances\\${slug}`
      : cap.id === 'prism'
      ? `%APPDATA%\\PrismLauncher\\instances\\${slug}\\.minecraft`
      : cap.id === 'modrinth-app'
      ? `%APPDATA%\\ModrinthApp\\profiles\\${slug}`
      : cap.id === 'curseforge'
      ? `%USERPROFILE%\\curseforge\\minecraft\\Instances\\${slug}`
      : cap.id === 'atlauncher'
      ? `%APPDATA%\\ATLauncher\\instances\\${slug}`
      : `%APPDATA%\\.minecraft\\modx-instances\\${slug}`;

  const steps: string[] = [];
  if (opts.target === 'server') {
    steps.push(
      `Install Java ${javaMajor} or newer on the host machine.`,
      `Create a dedicated empty folder for the server (${opts.platform === 'windows' ? `e.g. C:\\MinecraftServers\\${slug}` : 'recommended on Windows/Linux PC or a hosted panel'}).`,
      `Install the official ${pack.loader} server loader${pack.loaderVersion ? ` (${pack.loaderVersion})` : ''} for Minecraft ${pack.minecraftVersion}.`,
      `Download every server-compatible mod listed in mod-checklist.md into the server's mods/ folder (client-only visuals and shaders are excluded).`,
      `Start the server once to generate eula.txt, read Mojang's EULA, and change eula=true only if you agree.`,
      `Back up the world/ folder before adding or updating mods in the future.`
    );
  } else if (opts.platform === 'android') {
    steps.push(
      `Confirm your device has free storage and allocate conservative RAM inside ${cap.name} (leave at least 2–3 GB free for Android).`,
      opts.instanceMode === 'existing'
        ? `Back up your existing worlds (saves/) inside ${cap.name} before changing mods.`
        : `Create a new profile/instance in ${cap.name} targeting Minecraft ${pack.minecraftVersion} with ${pack.loader}${pack.loaderVersion ? ` ${pack.loaderVersion}` : ''}.`,
      `Extract the MODX Manual Install ZIP and read README-FIRST.md for your exact download checklist.`,
      `Download each mod from its official Modrinth or CurseForge page on your phone.`,
      `Using ${cap.name}'s built-in file picker (or a scoped-storage-compatible file manager), copy .jar files into the instance's mods/ folder.`,
      hasShaders
        ? `Note: Heavy desktop shaders often run slowly or fail on mobile renderers. Test without shaders first.`
        : `Start with lower render distance (6–8 chunks) and increase only after confirming smooth gameplay.`
    );
  } else if (cap.id === 'prism' || cap.id === 'modrinth-app' || cap.id === 'atlauncher') {
    steps.push(
      `Preferred fast path: download the MODX .mrpack file and import it directly inside ${cap.name} (Add Instance → Import).`,
      opts.instanceMode === 'existing'
        ? `Back up your existing saves/ folder before updating any existing instance.`
        : `If installing manually instead of .mrpack, create a new isolated instance for Minecraft ${pack.minecraftVersion} + ${pack.loader}${pack.loaderVersion ? ` ${pack.loaderVersion}` : ''}.`,
      `Verify Java ${javaMajor}+ is selected in the instance settings.`,
      `Copy downloaded mod .jar files into mods/${hasResourcePacks ? ', resource packs into resourcepacks/' : ''}${hasShaders ? ', and shaders into shaderpacks/' : ''}.`,
      `Launch the instance directly from ${cap.name} using your existing launcher sign-in.`
    );
  } else if (cap.id === 'sklauncher') {
    steps.push(
      `Open SKlauncher and verify Java ${javaMajor}+ is available on Windows.`,
      opts.instanceMode === 'existing'
        ? `Back up your saves/ folder first so your existing worlds stay safe.`
        : `Create a new Installation in SKlauncher for ${pack.loader}${pack.loaderVersion ? ` ${pack.loaderVersion}` : ''} on Minecraft ${pack.minecraftVersion}, and set a dedicated custom Game Directory (e.g. %APPDATA%\\MODX-Instances\\${slug}) to keep worlds isolated.`,
      `Extract the MODX Manual Install ZIP and open README-FIRST.md for the exact verified mod list.`,
      `Download each listed .jar file from its official Modrinth/CurseForge link (no third-party mirrors).`,
      `Place .jar files into <your game directory>\\mods\\${hasResourcePacks ? ', texture packs into resourcepacks\\' : ''}${hasShaders ? ', shaders into shaderpacks\\' : ''}.`,
      `Launch the installation inside SKlauncher (MODX never asks for your Minecraft account password).`
    );
  } else if (cap.id === 'curseforge') {
    steps.push(
      `Export the CurseForge-compatible ZIP from MODX, or create a custom profile in CurseForge App for Minecraft ${pack.minecraftVersion} (${pack.loader}).`,
      `Remember: Modrinth-origin projects are not automatically mapped inside CurseForge App and may need to be added from the CurseForge catalog or manually.`,
      `Verify author distribution permissions for restricted downloads.`,
      `Copy manually downloaded files into the profile's mods/ folder and launch from CurseForge App.`
    );
  } else {
    steps.push(
      `Install the official ${pack.loader} loader installer for Minecraft ${pack.minecraftVersion} (Java ${javaMajor}+).`,
      opts.instanceMode === 'existing'
        ? `Back up %APPDATA%\\.minecraft\\saves\\ before changing any mods.`
        : `In the Official Minecraft Launcher under Installations, edit your modded profile and set a separate Game Directory so worlds stay isolated.`,
      `Download each mod from its official link in README-FIRST.md and place .jar files inside that Game Directory's mods/ folder.`,
      `Click Play in the Official Minecraft Launcher.`
    );
  }

  const folderTree =
    opts.target === 'server'
      ? [
          `${slug}-server/`,
          `├── mods/              ← server-compatible .jar files only`,
          `├── config/            ← generated on first server start`,
          `├── world/             ← back up before every update`,
          `├── eula.txt           ← set eula=true after reading`,
          `└── mod-checklist.md   ← exact versions from MODX`,
        ]
      : [
          `${slug}/`,
          `├── mods/              ← ${enabledMods.filter((m) => m.projectType === 'mod').length} mod .jar file(s)`,
          ...(hasResourcePacks
            ? [`├── resourcepacks/     ← ${enabledMods.filter((m) => m.projectType === 'resourcepack').length} resource pack .zip file(s)`]
            : []),
          ...(hasShaders
            ? [`├── shaderpacks/       ← ${enabledMods.filter((m) => m.projectType === 'shader').length} shader pack .zip file(s)`]
            : []),
          ...(hasDatapacks
            ? [`├── saves/<world>/datapacks/  ← ${enabledMods.filter((m) => m.projectType === 'datapack').length} datapack(s)`]
            : []),
          `├── config/            ← auto-generated on first launch`,
          `└── saves/             ← your worlds (always back up!)`,
        ];

  const copyablePaths =
    opts.platform === 'windows'
      ? [
          { label: 'Recommended instance path', value: basePathHint },
          { label: 'Mods folder', value: opts.target === 'server' ? `${basePathHint}\\mods` : `${basePathHint}\\mods` },
          ...(hasResourcePacks ? [{ label: 'Resource packs folder', value: `${basePathHint}\\resourcepacks` }] : []),
          ...(hasShaders ? [{ label: 'Shader packs folder', value: `${basePathHint}\\shaderpacks` }] : []),
        ]
      : [
          { label: 'Instance storage note', value: cap.androidPathNote ?? 'Use launcher built-in file manager.' },
          { label: 'Target subfolders', value: 'mods/ (and optional resourcepacks/, shaderpacks/)' },
        ];

  return {
    title: `${cap.name} — ${opts.target === 'server' ? 'Dedicated Server' : opts.platform === 'android' ? 'Android' : 'Windows'} Guide`,
    launcherName: cap.name,
    platform: opts.platform,
    requiredJavaMajor: javaMajor,
    basePathHint,
    steps,
    folderTree,
    copyablePaths,
    safetyNotes: [
      'Always back up saves/ (or world/) before updating or removing mods.',
      'Only download mods from their official Modrinth or CurseForge project pages.',
      'Keep Minecraft account sign-in strictly inside your launcher.',
      'Never run untrusted .bat/.sh scripts bundled inside third-party archives.',
    ],
    troubleshooting: [
      `Crash on startup with "UnsupportedClassVersionError": switch to Java ${javaMajor}+ in launcher settings.`,
      'Missing dependency error: open My Modpacks → Validate in MODX and download any newly listed dependency.',
      'Mixing loaders (e.g. Fabric mod inside Forge) will prevent launch — match every JAR to your loader.',
      ...(opts.platform === 'android'
        ? ['If Android blocks Android/data access, use the launcher’s built-in import/file picker or a Shizuku/SAF-compatible manager.']
        : []),
    ],
  };
}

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
