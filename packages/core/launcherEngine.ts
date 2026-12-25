/**
 * MODX Universal Launcher Integration Engine
 *
 * Extensible adapter registry covering Windows and Android launchers.
 * Every launcher owns its own adapter describing documented capabilities only:
 * - Never invents undocumented CLI flags or Android intents.
 * - Never defaults to Prism Launcher when another launcher is selected or detected.
 * - Distinguishes opening a launcher from confirming Minecraft launched.
 * - Keeps authentication strictly inside the legitimate launcher.
 */

import type { ModLoader, PackModEntry } from './schemas.ts';
import {
  LAUNCHER_CAPABILITIES,
  getRequiredJavaMajorVersion,
  sanitizeServerAddress,
  type CapabilityState,
  type LauncherCapability,
  type LauncherPlatform,
} from './connect.ts';

export type TargetPlatform = 'windows' | 'android' | 'other';

export interface DetectedLauncherState {
  id: string;
  detected: boolean;
  executablePath?: string | null;
  instancesDir?: string | null;
  platform?: LauncherPlatform;
}

export interface LauncherPackRef {
  id: string;
  name: string;
  minecraftVersion: string;
  loader: ModLoader;
  loaderVersion?: string;
  serverAddress?: string;
  mods?: PackModEntry[];
}

export interface ProfileConfigArtifact {
  format: 'prism-instance-cfg' | 'launcher-profiles-json' | 'none';
  relativeFile: string;
  requiresLauncherClosed: boolean;
  content: string;
  profileKey: string;
  notes: string[];
}

export type PlayActionOutcome =
  | 'direct-game-launch'
  | 'open-launcher-guided'
  | 'android-intent-guided'
  | 'manual-handoff'
  | 'missing-launcher';

export interface PlayActionPlan {
  selectedLauncherId: string;
  launcherName: string;
  platform: LauncherPlatform;
  outcome: PlayActionOutcome;
  launchKind: 'direct-instance' | 'launcher-window' | 'android-app-intent' | 'none';
  /** Documented command/intent summary only — never invented flags. */
  commandHint?: string;
  androidPackageName?: string;
  instanceDir: string;
  requiredJavaMajor: number;
  profileAutomation: CapabilityState;
  launchConfirmed: false;
  remainingSteps: string[];
  warnings: string[];
}

export interface RelinkPlan {
  ok: boolean;
  fromLauncherId: string;
  toLauncherId: string;
  toLauncherName: string;
  redownloadsMods: false;
  preservesWorlds: true;
  profileFormat: 'prism-instance-cfg' | 'launcher-profiles-json' | 'none';
  notes: string[];
  warnings: string[];
}

export interface MultiplayerHandoffPlan {
  launcherId: string;
  serverAddress?: string;
  automaticServerJoin: boolean;
  copyableAddress?: string;
  steps: string[];
}

export interface LauncherDiagnosticItem {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  canAutoRepair: boolean;
}

export interface LauncherAdapter {
  readonly id: string;
  readonly name: string;
  readonly platform: LauncherPlatform;
  readonly capability: LauncherCapability;
  readonly executableNames: ReadonlyArray<string>;
  readonly androidPackageName?: string;
  readonly supportsWorkDirFlag: boolean;
  readonly profileFormat: 'prism-instance-cfg' | 'launcher-profiles-json' | 'none';
  readonly androidFileImport: ReadonlyArray<'mrpack' | 'curseforge-zip' | 'modx-json'>;
  resolveInstanceDir(baseRoot: string, packName: string): string;
  buildProfileConfig(pack: LauncherPackRef, opts?: {
    instanceDir?: string;
    javaDir?: string;
    maxMemoryMB?: number;
  }): ProfileConfigArtifact;
  planPlayAction(pack: LauncherPackRef, state: {
    detected: boolean;
    executablePath?: string | null;
    instanceDir: string;
    hasExistingProfile?: boolean;
  }): PlayActionPlan;
  planRelink(fromLauncherId: string, instanceDir: string, pack: LauncherPackRef): RelinkPlan;
  planMultiplayerHandoff(pack: LauncherPackRef, serverAddress?: string): MultiplayerHandoffPlan;
  diagnoseInstance(ctx: {
    instanceDir: string;
    minecraftVersion: string;
    loader: ModLoader;
    hasInstanceCfg: boolean;
    hasLauncherProfilesEntry: boolean;
    detectedJavaMajors: number[];
    platform: TargetPlatform;
  }): LauncherDiagnosticItem[];
}

export function slugifyInstanceName(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'MODX-Instance';
}

export function isValidAndroidPackageName(pkg: string): boolean {
  if (!pkg || pkg.length > 150) return false;
  return /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(pkg);
}

function getCap(id: string): LauncherCapability {
  const cap = LAUNCHER_CAPABILITIES.find((c) => c.id === id);
  if (!cap) {
    throw new Error(`Missing capability metadata for launcher adapter "${id}"`);
  }
  return cap;
}

function formatVersionId(pack: LauncherPackRef): string {
  if (pack.loader === 'fabric' && pack.loaderVersion) {
    return `fabric-loader-${pack.loaderVersion}-${pack.minecraftVersion}`;
  }
  if (pack.loader === 'quilt' && pack.loaderVersion) {
    return `quilt-loader-${pack.loaderVersion}-${pack.minecraftVersion}`;
  }
  return pack.minecraftVersion;
}

function createStandardLauncherProfilesArtifact(
  pack: LauncherPackRef,
  instanceDir: string,
  javaDir?: string,
  maxMemoryMB?: number,
  extraNote?: string
): ProfileConfigArtifact {
  const slug = slugifyInstanceName(pack.name).toLowerCase();
  const profileKey = `modx-${slug}`;
  const nowIso = new Date().toISOString();
  const versionId = formatVersionId(pack);
  const profileEntry: Record<string, unknown> = {
    name: `MODX: ${pack.name.slice(0, 60)}`,
    type: 'custom',
    created: nowIso,
    lastUsed: nowIso,
    lastVersionId: versionId,
    gameDir: instanceDir,
  };
  if (javaDir) {
    profileEntry.javaDir = javaDir;
  }
  if (maxMemoryMB && Number.isFinite(maxMemoryMB)) {
    const clamped = Math.max(1024, Math.min(32768, Math.round(maxMemoryMB)));
    profileEntry.javaArgs = `-Xmx${clamped}M -XX:+UnlockExperimentalVMOptions -XX:+UseG1GC`;
  }
  return {
    format: 'launcher-profiles-json',
    relativeFile: 'launcher_profiles.json',
    requiresLauncherClosed: true,
    profileKey,
    content: JSON.stringify({ [profileKey]: profileEntry }, null, 2),
    notes: [
      `Merges non-destructively into launcher_profiles.json under key "${profileKey}" while preserving all existing profiles and accounts.`,
      'Close the launcher before applying profile updates so it does not overwrite externally added entries on exit.',
      ...(extraNote ? [extraNote] : []),
    ],
  };
}

function joinPath(base: string, leaf: string, platform: LauncherPlatform): string {
  const sep = platform === 'windows' || base.includes('\\') ? '\\' : '/';
  const trimmed = base.replace(/[\\/]+$/, '');
  return `${trimmed}${sep}${leaf}`;
}

function createBaseDiagnostics(ctx: {
  minecraftVersion: string;
  detectedJavaMajors: number[];
  launcherName: string;
}): LauncherDiagnosticItem[] {
  const req = getRequiredJavaMajorVersion(ctx.minecraftVersion);
  const items: LauncherDiagnosticItem[] = [];
  if (ctx.detectedJavaMajors.length === 0) {
    items.push({
      id: 'missing-java',
      severity: 'warning',
      title: `Java ${req}+ not auto-detected`,
      detail: `Minecraft ${ctx.minecraftVersion} requires Java ${req} or newer. Verify the runtime inside ${ctx.launcherName}.`,
      canAutoRepair: false,
    });
  } else if (!ctx.detectedJavaMajors.some((m) => m >= req)) {
    items.push({
      id: 'java-too-old',
      severity: 'critical',
      title: `Java ${req}+ required`,
      detail: `Detected Java ${ctx.detectedJavaMajors.join(', ')}, which is older than Java ${req} required by Minecraft ${ctx.minecraftVersion}.`,
      canAutoRepair: false,
    });
  }
  return items;
}

const sklauncherAdapter: LauncherAdapter = {
  id: 'sklauncher',
  name: 'SKlauncher',
  platform: 'windows',
  capability: getCap('sklauncher'),
  executableNames: ['SKlauncher.exe', 'sklauncher.exe', 'SKlauncher.jar'],
  supportsWorkDirFlag: true,
  profileFormat: 'launcher-profiles-json',
  androidFileImport: [],
  resolveInstanceDir(baseRoot, packName) {
    const slug = slugifyInstanceName(packName);
    return joinPath(baseRoot, `${slug}\\.minecraft`, 'windows');
  },
  buildProfileConfig(pack, opts) {
    const instanceDir = opts?.instanceDir ?? `%APPDATA%\\MODX-Instances\\${slugifyInstanceName(pack.name)}\\.minecraft`;
    return createStandardLauncherProfilesArtifact(
      pack,
      instanceDir,
      opts?.javaDir,
      opts?.maxMemoryMB,
      pack.loader === 'fabric'
        ? `Select Fabric ${pack.loaderVersion ?? ''} for Minecraft ${pack.minecraftVersion} inside SKlauncher Installations Manager if the version JSON is not yet installed.`
        : undefined
    );
  },
  planPlayAction(pack, state) {
    const javaMajor = getRequiredJavaMajorVersion(pack.minecraftVersion);
    if (!state.detected && !state.executablePath) {
      return {
        selectedLauncherId: 'sklauncher',
        launcherName: 'SKlauncher',
        platform: 'windows',
        outcome: 'missing-launcher',
        launchKind: 'none',
        instanceDir: state.instanceDir,
        requiredJavaMajor: javaMajor,
        profileAutomation: 'supported',
        launchConfirmed: false,
        remainingSteps: [
          'Install SKlauncher from https://skmedix.pl/ or locate SKlauncher.exe manually in Settings.',
          `Your prepared mods stay safe at ${state.instanceDir}.`,
        ],
        warnings: ['SKlauncher executable was not detected automatically.'],
      };
    }
    return {
      selectedLauncherId: 'sklauncher',
      launcherName: 'SKlauncher',
      platform: 'windows',
      outcome: 'open-launcher-guided',
      launchKind: 'launcher-window',
      commandHint: state.executablePath
        ? `"${state.executablePath}"`
        : 'SKlauncher.exe (supports documented --workDir <abs_path> only; no undocumented game-launch flags assumed)',
      instanceDir: state.instanceDir,
      requiredJavaMajor: javaMajor,
      profileAutomation: 'supported',
      launchConfirmed: false,
      remainingSteps: state.hasExistingProfile
        ? [
            `SKlauncher opens with profile "MODX: ${pack.name}" pre-configured to ${state.instanceDir}.`,
            'Select the profile inside SKlauncher and press Play (sign-in stays inside SKlauncher).',
          ]
        : [
            `Create or confirm profile "MODX: ${pack.name}" in SKlauncher Installations Manager with ${pack.loader} for Minecraft ${pack.minecraftVersion}.`,
            `Set Game Directory to ${state.instanceDir} (mods are already downloaded and verified).`,
            'Click Play inside SKlauncher.',
          ],
      warnings: [
        'SKlauncher does not document CLI flags to auto-boot directly into Minecraft. MODX Connect opens SKlauncher and prepares launcher_profiles.json safely.',
      ],
    };
  },
  planRelink(fromLauncherId, instanceDir, pack) {
    return {
      ok: true,
      fromLauncherId,
      toLauncherId: 'sklauncher',
      toLauncherName: 'SKlauncher',
      redownloadsMods: false,
      preservesWorlds: true,
      profileFormat: 'launcher-profiles-json',
      notes: [
        `Links SKlauncher profile "MODX: ${pack.name}" directly to existing game directory ${instanceDir}.`,
        'Zero mods will be redownloaded and existing saves/ worlds remain untouched.',
      ],
      warnings: ['Close SKlauncher before writing launcher_profiles.json so the profile is not overwritten.'],
    };
  },
  planMultiplayerHandoff(_pack, serverAddress) {
    const clean = sanitizeServerAddress(serverAddress);
    return {
      launcherId: 'sklauncher',
      serverAddress: clean,
      automaticServerJoin: false,
      copyableAddress: clean,
      steps: clean
        ? [
            `Copy server address: ${clean}`,
            'Launch your MODX profile in SKlauncher, open Multiplayer → Add Server / Direct Connection, and paste the address.',
          ]
        : ['Launch your MODX profile in SKlauncher and open Multiplayer.'],
    };
  },
  diagnoseInstance(ctx) {
    const items = createBaseDiagnostics({
      minecraftVersion: ctx.minecraftVersion,
      detectedJavaMajors: ctx.detectedJavaMajors,
      launcherName: 'SKlauncher',
    });
    if (!ctx.hasLauncherProfilesEntry) {
      items.push({
        id: 'sklauncher-missing-profile',
        severity: 'warning',
        title: 'SKlauncher profile entry not registered',
        detail: 'Close SKlauncher and use "Prepare SKlauncher Profile" to add this isolated game directory safely to launcher_profiles.json.',
        canAutoRepair: true,
      });
    }
    return items;
  },
};

const prismAdapter: LauncherAdapter = {
  id: 'prism',
  name: 'Prism Launcher',
  platform: 'cross-platform',
  capability: getCap('prism'),
  executableNames: ['prismlauncher.exe', 'prismlauncher'],
  supportsWorkDirFlag: false,
  profileFormat: 'prism-instance-cfg',
  androidFileImport: [],
  resolveInstanceDir(baseRoot, packName) {
    return joinPath(baseRoot, slugifyInstanceName(packName), 'cross-platform');
  },
  buildProfileConfig(pack) {
    const safeName = pack.name.replace(/[\r\n]/g, ' ').slice(0, 80);
    return {
      format: 'prism-instance-cfg',
      relativeFile: 'instance.cfg',
      requiresLauncherClosed: false,
      profileKey: slugifyInstanceName(pack.name),
      content: `InstanceType=OneSix\nname=${safeName}\n`,
      notes: ['Writes minimal Prism Launcher instance.cfg only if missing so existing settings stay untouched.'],
    };
  },
  planPlayAction(pack, state) {
    const javaMajor = getRequiredJavaMajorVersion(pack.minecraftVersion);
    const safeFolder = slugifyInstanceName(pack.name);
    const safeServer = sanitizeServerAddress(pack.serverAddress);
    if (!state.detected && !state.executablePath) {
      return {
        selectedLauncherId: 'prism',
        launcherName: 'Prism Launcher',
        platform: 'cross-platform',
        outcome: 'missing-launcher',
        launchKind: 'none',
        instanceDir: state.instanceDir,
        requiredJavaMajor: javaMajor,
        profileAutomation: 'supported',
        launchConfirmed: false,
        remainingSteps: [
          'Install Prism Launcher or select another detected launcher (e.g. SKlauncher) in Settings.',
        ],
        warnings: ['Prism Launcher is not installed on this device.'],
      };
    }
    return {
      selectedLauncherId: 'prism',
      launcherName: 'Prism Launcher',
      platform: 'cross-platform',
      outcome: 'direct-game-launch',
      launchKind: 'direct-instance',
      commandHint: safeServer
        ? `prismlauncher -l ${safeFolder} --server ${safeServer}`
        : `prismlauncher -l ${safeFolder}`,
      instanceDir: state.instanceDir,
      requiredJavaMajor: javaMajor,
      profileAutomation: 'supported',
      launchConfirmed: false,
      remainingSteps: [
        'Prism Launcher receives the documented -l launch request.',
        'If prompted to sign in or finish loader setup, complete it inside Prism Launcher.',
      ],
      warnings: [],
    };
  },
  planRelink(fromLauncherId, instanceDir, pack) {
    return {
      ok: true,
      fromLauncherId,
      toLauncherId: 'prism',
      toLauncherName: 'Prism Launcher',
      redownloadsMods: false,
      preservesWorlds: true,
      profileFormat: 'prism-instance-cfg',
      notes: [
        `Adds instance.cfg next to ${instanceDir} for "${pack.name}" without touching mods/ or saves/.`,
      ],
      warnings: [],
    };
  },
  planMultiplayerHandoff(_pack, serverAddress) {
    const clean = sanitizeServerAddress(serverAddress);
    return {
      launcherId: 'prism',
      serverAddress: clean,
      automaticServerJoin: Boolean(clean),
      copyableAddress: clean,
      steps: clean
        ? [`Prism Launcher supports documented --server ${clean} handoff when launching the instance.`]
        : ['Launch your instance directly from Prism Launcher.'],
    };
  },
  diagnoseInstance(ctx) {
    const items = createBaseDiagnostics({
      minecraftVersion: ctx.minecraftVersion,
      detectedJavaMajors: ctx.detectedJavaMajors,
      launcherName: 'Prism Launcher',
    });
    if (!ctx.hasInstanceCfg) {
      items.push({
        id: 'missing-cfg',
        severity: 'warning',
        title: 'Missing Prism instance.cfg',
        detail: 'Recreating a minimal instance.cfg helps Prism Launcher recognize this isolated instance.',
        canAutoRepair: true,
      });
    }
    return items;
  },
};

function createGuidedMrpackAdapter(
  id: 'modrinth-app' | 'atlauncher',
  name: string,
  executableNames: string[]
): LauncherAdapter {
  return {
    id,
    name,
    platform: 'cross-platform',
    capability: getCap(id),
    executableNames,
    supportsWorkDirFlag: false,
    profileFormat: 'none',
    androidFileImport: [],
    resolveInstanceDir(baseRoot, packName) {
      return joinPath(baseRoot, slugifyInstanceName(packName), 'cross-platform');
    },
    buildProfileConfig(pack) {
      return {
        format: 'none',
        relativeFile: '',
        requiresLauncherClosed: false,
        profileKey: slugifyInstanceName(pack.name),
        content: '',
        notes: [`${name} imports standard .mrpack archives directly via its UI.`],
      };
    },
    planPlayAction(pack, state) {
      return {
        selectedLauncherId: id,
        launcherName: name,
        platform: 'cross-platform',
        outcome: state.detected ? 'open-launcher-guided' : 'missing-launcher',
        launchKind: state.detected ? 'launcher-window' : 'none',
        instanceDir: state.instanceDir,
        requiredJavaMajor: getRequiredJavaMajorVersion(pack.minecraftVersion),
        profileAutomation: 'manual-only',
        launchConfirmed: false,
        remainingSteps: state.detected
          ? [
              `Open ${name} and select your imported "${pack.name}" profile.`,
              'Click Play inside the launcher.',
            ]
          : [`Install ${name} or switch to another detected launcher in Settings.`],
        warnings: [`${name} does not guarantee external CLI game launching across updates.`],
      };
    },
    planRelink(fromLauncherId, instanceDir) {
      return {
        ok: true,
        fromLauncherId,
        toLauncherId: id,
        toLauncherName: name,
        redownloadsMods: false,
        preservesWorlds: true,
        profileFormat: 'none',
        notes: [`Records ${name} as the preferred launcher for ${instanceDir}.`],
        warnings: [`If ${name} does not list external folders, import the pack's .mrpack once.`],
      };
    },
    planMultiplayerHandoff(_pack, serverAddress) {
      const clean = sanitizeServerAddress(serverAddress);
      return {
        launcherId: id,
        serverAddress: clean,
        automaticServerJoin: false,
        copyableAddress: clean,
        steps: clean
          ? [`Copy server address ${clean} and join via Multiplayer inside ${name}.`]
          : [`Open Multiplayer inside ${name}.`],
      };
    },
    diagnoseInstance(ctx) {
      return createBaseDiagnostics({
        minecraftVersion: ctx.minecraftVersion,
        detectedJavaMajors: ctx.detectedJavaMajors,
        launcherName: name,
      });
    },
  };
}

const curseforgeAdapter: LauncherAdapter = {
  id: 'curseforge',
  name: 'CurseForge App',
  platform: 'cross-platform',
  capability: getCap('curseforge'),
  executableNames: ['CurseForge.exe'],
  supportsWorkDirFlag: false,
  profileFormat: 'none',
  androidFileImport: [],
  resolveInstanceDir(baseRoot, packName) {
    return joinPath(baseRoot, slugifyInstanceName(packName), 'cross-platform');
  },
  buildProfileConfig(pack) {
    return {
      format: 'none',
      relativeFile: 'manifest.json',
      requiresLauncherClosed: false,
      profileKey: slugifyInstanceName(pack.name),
      content: '',
      notes: ['CurseForge App imports CurseForge manifest.json ZIP exports.'],
    };
  },
  planPlayAction(pack, state) {
    return {
      selectedLauncherId: 'curseforge',
      launcherName: 'CurseForge App',
      platform: 'cross-platform',
      outcome: state.detected ? 'open-launcher-guided' : 'missing-launcher',
      launchKind: state.detected ? 'launcher-window' : 'none',
      instanceDir: state.instanceDir,
      requiredJavaMajor: getRequiredJavaMajorVersion(pack.minecraftVersion),
      profileAutomation: 'manual-only',
      launchConfirmed: false,
      remainingSteps: state.detected
        ? ['Open CurseForge App, select your profile, and press Play.']
        : ['Install CurseForge App or choose another detected launcher.'],
      warnings: ['CurseForge App does not expose documented CLI game-launch arguments.'],
    };
  },
  planRelink(fromLauncherId, instanceDir) {
    return {
      ok: true,
      fromLauncherId,
      toLauncherId: 'curseforge',
      toLauncherName: 'CurseForge App',
      redownloadsMods: false,
      preservesWorlds: true,
      profileFormat: 'none',
      notes: [`Tracks ${instanceDir} under CurseForge App without deleting mods or saves.`],
      warnings: ['Cross-provider Modrinth mods may require manual mapping inside CurseForge App.'],
    };
  },
  planMultiplayerHandoff(_pack, serverAddress) {
    const clean = sanitizeServerAddress(serverAddress);
    return {
      launcherId: 'curseforge',
      serverAddress: clean,
      automaticServerJoin: false,
      copyableAddress: clean,
      steps: clean ? [`Copy ${clean} and paste into Multiplayer → Direct Connection.`] : ['Open Multiplayer inside Minecraft.'],
    };
  },
  diagnoseInstance(ctx) {
    return createBaseDiagnostics({
      minecraftVersion: ctx.minecraftVersion,
      detectedJavaMajors: ctx.detectedJavaMajors,
      launcherName: 'CurseForge App',
    });
  },
};

const officialAdapter: LauncherAdapter = {
  id: 'minecraft-official',
  name: 'Official Minecraft Launcher',
  platform: 'cross-platform',
  capability: getCap('minecraft-official'),
  executableNames: ['Minecraft.exe', 'MinecraftLauncher.exe'],
  supportsWorkDirFlag: false,
  profileFormat: 'launcher-profiles-json',
  androidFileImport: [],
  resolveInstanceDir(baseRoot, packName) {
    return joinPath(baseRoot, `modx-instances\\${slugifyInstanceName(packName)}`, 'windows');
  },
  buildProfileConfig(pack, opts) {
    return createStandardLauncherProfilesArtifact(pack, opts?.instanceDir ?? '', opts?.javaDir, opts?.maxMemoryMB);
  },
  planPlayAction(pack, state) {
    return {
      selectedLauncherId: 'minecraft-official',
      launcherName: 'Official Minecraft Launcher',
      platform: 'cross-platform',
      outcome: state.detected ? 'open-launcher-guided' : 'missing-launcher',
      launchKind: state.detected ? 'launcher-window' : 'none',
      instanceDir: state.instanceDir,
      requiredJavaMajor: getRequiredJavaMajorVersion(pack.minecraftVersion),
      profileAutomation: 'experimental',
      launchConfirmed: false,
      remainingSteps: [
        'Open Official Minecraft Launcher → Installations.',
        `Select the profile pointing to ${state.instanceDir} and click Play.`,
      ],
      warnings: ['Official Minecraft Launcher has no documented third-party .mrpack import or CLI auto-launch.'],
    };
  },
  planRelink(fromLauncherId, instanceDir, pack) {
    return {
      ok: true,
      fromLauncherId,
      toLauncherId: 'minecraft-official',
      toLauncherName: 'Official Minecraft Launcher',
      redownloadsMods: false,
      preservesWorlds: true,
      profileFormat: 'launcher-profiles-json',
      notes: [`Prepares a launcher_profiles.json entry for "${pack.name}" pointing to ${instanceDir}.`],
      warnings: ['Close the Official Minecraft Launcher before updating launcher_profiles.json.'],
    };
  },
  planMultiplayerHandoff(_pack, serverAddress) {
    const clean = sanitizeServerAddress(serverAddress);
    return {
      launcherId: 'minecraft-official',
      serverAddress: clean,
      automaticServerJoin: false,
      copyableAddress: clean,
      steps: clean ? [`Copy ${clean} and add it in Minecraft Multiplayer.`] : ['Open Multiplayer inside Minecraft.'],
    };
  },
  diagnoseInstance(ctx) {
    const items = createBaseDiagnostics({
      minecraftVersion: ctx.minecraftVersion,
      detectedJavaMajors: ctx.detectedJavaMajors,
      launcherName: 'Official Minecraft Launcher',
    });
    if (!ctx.hasLauncherProfilesEntry) {
      items.push({
        id: 'official-missing-profile',
        severity: 'warning',
        title: 'Custom installation profile not registered',
        detail: 'Add a custom Game Directory in Installations pointing to this instance to keep worlds isolated.',
        canAutoRepair: true,
      });
    }
    return items;
  },
};

function createAndroidAdapter(
  id: 'pojavlauncher' | 'mj-launcher',
  name: string,
  packageName: string,
  androidFileImport: ReadonlyArray<'mrpack' | 'curseforge-zip' | 'modx-json'>
): LauncherAdapter {
  return {
    id,
    name,
    platform: 'android',
    capability: getCap(id),
    executableNames: [],
    androidPackageName: packageName,
    supportsWorkDirFlag: false,
    profileFormat: id === 'pojavlauncher' ? 'launcher-profiles-json' : 'none',
    androidFileImport,
    resolveInstanceDir(baseRoot, packName) {
      return joinPath(baseRoot, slugifyInstanceName(packName), 'android');
    },
    buildProfileConfig(pack, opts) {
      if (id === 'pojavlauncher') {
        return createStandardLauncherProfilesArtifact(
          pack,
          opts?.instanceDir ?? `/storage/emulated/0/Android/data/${packageName}/files/.minecraft`,
          undefined,
          opts?.maxMemoryMB ?? 2048,
          'Android scoped storage restricts direct writes to Android/data on Android 11+; grant folder access via SAF or import inside PojavLauncher.'
        );
      }
      return {
        format: 'none',
        relativeFile: '',
        requiresLauncherClosed: false,
        profileKey: slugifyInstanceName(pack.name),
        content: '',
        notes: [
          'MJ Launcher (MojoLauncher) supports importing .mrpack archives directly through the launcher interface or Android share/open handoff.',
        ],
      };
    },
    planPlayAction(pack, state) {
      const javaMajor = getRequiredJavaMajorVersion(pack.minecraftVersion);
      return {
        selectedLauncherId: id,
        launcherName: name,
        platform: 'android',
        outcome: state.detected ? 'android-intent-guided' : 'manual-handoff',
        launchKind: state.detected ? 'android-app-intent' : 'none',
        androidPackageName: packageName,
        commandHint: `Android Launch Intent: getLaunchIntentForPackage("${packageName}")`,
        instanceDir: state.instanceDir,
        requiredJavaMajor: javaMajor,
        profileAutomation: id === 'mj-launcher' ? 'experimental' : 'manual-only',
        launchConfirmed: false,
        remainingSteps: state.detected
          ? [
              `MODX Connect opens ${name} via its documented Android launch intent.`,
              id === 'mj-launcher'
                ? `If not yet imported, share or open the verified .mrpack inside ${name}.`
                : `Select your "${pack.name}" profile (${pack.loader} · MC ${pack.minecraftVersion}) inside ${name} and press Play.`,
            ]
          : [
              `Install ${name} (${packageName}) on your Android device.`,
              'Re-open MODX Connect to retry launch handoff without redownloading mods.',
            ],
        warnings: [
          'Android scoped storage protects app data; MODX Connect never attempts to bypass OS storage restrictions.',
          'Physical Android device testing is required to confirm runtime launch behavior.',
        ],
      };
    },
    planRelink(fromLauncherId, instanceDir) {
      return {
        ok: true,
        fromLauncherId,
        toLauncherId: id,
        toLauncherName: name,
        redownloadsMods: false,
        preservesWorlds: true,
        profileFormat: id === 'pojavlauncher' ? 'launcher-profiles-json' : 'none',
        notes: [`Switches launcher target to ${name} (${packageName}) for ${instanceDir}.`],
        warnings: ['Android scoped storage may require selecting the launcher directory once via the system picker.'],
      };
    },
    planMultiplayerHandoff(_pack, serverAddress) {
      const clean = sanitizeServerAddress(serverAddress);
      return {
        launcherId: id,
        serverAddress: clean,
        automaticServerJoin: false,
        copyableAddress: clean,
        steps: clean
          ? [`Copy server address: ${clean}`, `Open ${name}, boot your pack, and paste into Multiplayer → Add Server.`]
          : [`Open ${name}, boot your pack, and open Multiplayer.`],
      };
    },
    diagnoseInstance(ctx) {
      const items = createBaseDiagnostics({
        minecraftVersion: ctx.minecraftVersion,
        detectedJavaMajors: ctx.detectedJavaMajors,
        launcherName: name,
      });
      if (ctx.platform === 'android') {
        items.push({
          id: 'android-memory-check',
          severity: 'info',
          title: 'Mobile RAM & renderer check',
          detail: 'Leave 2–3 GB free for Android OS. Prefer Sodium/Lithium Fabric packs and disable heavy desktop shaders if FPS drops.',
          canAutoRepair: false,
        });
      }
      return items;
    },
  };
}

export const LAUNCHER_ADAPTERS: ReadonlyArray<LauncherAdapter> = [
  sklauncherAdapter,
  prismAdapter,
  createGuidedMrpackAdapter('modrinth-app', 'Modrinth App', ['Modrinth App.exe', 'modrinth-app']),
  curseforgeAdapter,
  createGuidedMrpackAdapter('atlauncher', 'ATLauncher', ['ATLauncher.exe', 'atlauncher']),
  officialAdapter,
  createAndroidAdapter('pojavlauncher', 'PojavLauncher', 'net.kdt.pojavlaunch', ['modx-json']),
  createAndroidAdapter('mj-launcher', 'MJ Launcher', 'git.artdeell.mjlaunch', ['mrpack', 'curseforge-zip', 'modx-json']),
];

const ADAPTER_MAP = new Map(LAUNCHER_ADAPTERS.map((a) => [a.id, a]));

export function getLauncherAdapter(id: string): LauncherAdapter | undefined {
  return ADAPTER_MAP.get(id);
}

export function getAdaptersForPlatform(platform: TargetPlatform): LauncherAdapter[] {
  return LAUNCHER_ADAPTERS.filter((a) => {
    if (platform === 'android') return a.platform === 'android';
    if (platform === 'windows') return a.platform === 'windows' || a.platform === 'cross-platform';
    return true;
  });
}

/**
 * Selects the best launcher WITHOUT ever defaulting to an unavailable Prism Launcher.
 * 1. If user's preferredId is detected and valid for this platform → use it.
 * 2. Otherwise pick the first ACTUALLY detected launcher on this platform.
 * 3. Otherwise return preferredId if valid for this platform (or first platform adapter).
 */
export function selectRecommendedLauncherId(
  detected: ReadonlyArray<DetectedLauncherState>,
  preferredId: string | undefined | null,
  platform: TargetPlatform
): string {
  const platformAdapters = getAdaptersForPlatform(platform);
  const platformIds = new Set(platformAdapters.map((a) => a.id));
  const detectedMap = new Map(detected.map((d) => [d.id, d]));

  if (preferredId && platformIds.has(preferredId) && detectedMap.get(preferredId)?.detected) {
    return preferredId;
  }

  for (const adapter of platformAdapters) {
    if (detectedMap.get(adapter.id)?.detected) {
      return adapter.id;
    }
  }

  if (preferredId && platformIds.has(preferredId)) {
    return preferredId;
  }

  return platform === 'android' ? 'mj-launcher' : 'sklauncher';
}

export interface MobileCompatibilityReport {
  riskLevel: 'good' | 'caution' | 'high';
  recommendedRamMB: number;
  requiredJavaMajor: number;
  rendererGuidance: string;
  warnings: string[];
}

export function evaluateMobileCompatibility(
  pack: { minecraftVersion: string; loader: ModLoader; mods: PackModEntry[] },
  deviceRamGB = 6
): MobileCompatibilityReport {
  const enabled = pack.mods.filter((m) => m.enabled);
  const modCount = enabled.filter((m) => m.projectType === 'mod').length;
  const hasShaders = enabled.some((m) => m.projectType === 'shader');
  const warnings: string[] = [];

  if (pack.loader === 'forge' || pack.loader === 'neoforge') {
    warnings.push('Fabric generally runs faster and uses less RAM on Android devices than Forge/NeoForge.');
  }
  if (hasShaders) {
    warnings.push('Desktop shader packs often drop FPS significantly or fail on mobile OpenGL ES renderers. Disable shaders first when testing.');
  }
  if (modCount > 60) {
    warnings.push(`High mod count (${modCount}) may exceed mobile RAM limits. Consider trimming optional content mods.`);
  }
  if (deviceRamGB <= 4) {
    warnings.push('Low-memory device (≤4 GB RAM): allocate 1536–2048 MB heap max and set render distance to 6 chunks.');
  }

  const recommendedRamMB =
    deviceRamGB <= 4 ? 1792 : deviceRamGB <= 6 ? 2560 : Math.min(4096, Math.round(deviceRamGB * 420));

  const riskLevel: 'good' | 'caution' | 'high' =
    deviceRamGB <= 4 && (modCount > 35 || hasShaders)
      ? 'high'
      : warnings.length > 0
      ? 'caution'
      : 'good';

  return {
    riskLevel,
    recommendedRamMB,
    requiredJavaMajor: getRequiredJavaMajorVersion(pack.minecraftVersion),
    rendererGuidance:
      'Use GL4ES / Holy GL4ES for vanilla compatibility, or Zink / MobileGlues / LTW only on supported Snapdragon/Adreno GPUs if shaders or Sodium require it.',
    warnings,
  };
}
