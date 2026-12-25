import type { Modpack, PackModEntry, SyncPlayerProfile } from './schemas.ts';

export interface SplitMultiplayerResult {
  sharedRequired: PackModEntry[];
  serverOnly: PackModEntry[];
  clientOnlyOptional: PackModEntry[];
  uncertainEnvMods: PackModEntry[];
  deviceOptimizationCandidates: PackModEntry[];
  playerRecommendations: Array<{
    player: SyncPlayerProfile;
    includedMods: PackModEntry[];
    excludedOptionalMods: PackModEntry[];
    notes: string[];
  }>;
}

const OPTIMIZATION_SLUGS = new Set([
  'sodium',
  'embeddium',
  'lithium',
  'canary',
  'ferrite-core',
  'entityculling',
  'immediatelyfast',
  'modernfix',
  'starlight',
  'iris',
  'oculus',
  'distanthorizons',
]);

const HEAVY_CLIENT_SLUGS = new Set(['distanthorizons', 'iris', 'oculus', 'bobby', 'replaymod']);

export function splitPackForMultiplayer(
  pack: Modpack,
  players: SyncPlayerProfile[]
): SplitMultiplayerResult {
  const enabled = pack.mods.filter((m) => m.enabled);

  const sharedRequired: PackModEntry[] = [];
  const serverOnly: PackModEntry[] = [];
  const clientOnlyOptional: PackModEntry[] = [];
  const uncertainEnvMods: PackModEntry[] = [];
  const deviceOptimizationCandidates: PackModEntry[] = [];

  for (const mod of enabled) {
    const isOpt = OPTIMIZATION_SLUGS.has(mod.slug.toLowerCase());
    if (isOpt) {
      deviceOptimizationCandidates.push(mod);
    }

    // Visual client assets never belong in dedicated server packages
    if (mod.projectType === 'resourcepack' || mod.projectType === 'shader') {
      clientOnlyOptional.push(mod);
      continue;
    }

    if (mod.serverSide === 'unsupported' && mod.clientSide !== 'unsupported') {
      clientOnlyOptional.push(mod);
    } else if (mod.clientSide === 'unsupported' && mod.serverSide !== 'unsupported') {
      serverOnly.push(mod);
    } else if (mod.clientSide === 'optional' && mod.serverSide === 'optional' && isOpt) {
      clientOnlyOptional.push(mod);
    } else if (mod.clientSide === 'unknown' || mod.serverSide === 'unknown') {
      // Unknown environment — flag explicitly and keep shared so multiplayer doesn't silently break
      uncertainEnvMods.push(mod);
      sharedRequired.push(mod);
    } else {
      sharedRequired.push(mod);
    }
  }

  const playerRecommendations = players.map((player) => {
    const isConstrained =
      player.hardwareTier === 'android-launcher' ||
      player.hardwareTier === 'low-end-pc' ||
      player.allocatedRamMB <= 2560;

    const includedMods: PackModEntry[] = [...sharedRequired];
    const excludedOptionalMods: PackModEntry[] = [];
    const notes: string[] = [];

    for (const mod of clientOnlyOptional) {
      const isHeavyVisual =
        HEAVY_CLIENT_SLUGS.has(mod.slug.toLowerCase()) || mod.projectType === 'shader';
      if (isConstrained && isHeavyVisual && !player.preferVisuals) {
        excludedOptionalMods.push(mod);
      } else {
        includedMods.push(mod);
      }
    }

    if (isConstrained) {
      notes.push(
        `Low-resource profile active (${player.allocatedRamMB} MB allocated). All ${sharedRequired.length} shared gameplay mods are preserved for server compatibility.`
      );
      if (excludedOptionalMods.length > 0) {
        notes.push(
          `Excluded ${excludedOptionalMods.length} optional heavy visual mod(s) to reduce RAM/GPU strain.`
        );
      }
    } else if (player.preferVisuals) {
      notes.push('Standard/visual profile includes all shared gameplay and optional client mods.');
    } else {
      notes.push('Balanced profile includes all shared gameplay and lightweight client mods.');
    }

    if (uncertainEnvMods.length > 0) {
      notes.push(
        `${uncertainEnvMods.length} mod(s) have uncertain client/server metadata and were kept in shared gameplay.`
      );
    }

    return { player, includedMods, excludedOptionalMods, notes };
  });

  return {
    sharedRequired,
    serverOnly,
    clientOnlyOptional,
    uncertainEnvMods,
    deviceOptimizationCandidates,
    playerRecommendations,
  };
}

export interface PackDiffResult {
  missingInRight: PackModEntry[];
  extraInRight: PackModEntry[];
  versionMismatches: Array<{
    projectId: string;
    title: string;
    leftVersion: string;
    rightVersion: string;
  }>;
  loaderMismatch: boolean;
  mcVersionMismatch: boolean;
}

export function compareModpacks(left: Modpack, right: Modpack): PackDiffResult {
  const leftMap = new Map(left.mods.filter((m) => m.enabled).map((m) => [m.projectId, m]));
  const rightMap = new Map(right.mods.filter((m) => m.enabled).map((m) => [m.projectId, m]));

  const missingInRight: PackModEntry[] = [];
  const extraInRight: PackModEntry[] = [];
  const versionMismatches: PackDiffResult['versionMismatches'] = [];

  for (const [id, lMod] of leftMap) {
    const rMod = rightMap.get(id);
    if (!rMod) missingInRight.push(lMod);
    else if (lMod.versionId !== rMod.versionId) {
      versionMismatches.push({
        projectId: id,
        title: lMod.title,
        leftVersion: lMod.versionNumber,
        rightVersion: rMod.versionNumber,
      });
    }
  }
  for (const [id, rMod] of rightMap) {
    if (!leftMap.has(id)) extraInRight.push(rMod);
  }

  return {
    missingInRight,
    extraInRight,
    versionMismatches,
    loaderMismatch: left.loader !== right.loader,
    mcVersionMismatch: left.minecraftVersion !== right.minecraftVersion,
  };
}
