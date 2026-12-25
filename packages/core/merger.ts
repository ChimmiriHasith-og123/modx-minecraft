import type { ModLoader, Modpack, PackModEntry } from './schemas.ts';

export type MergeConflictKind =
  | 'version-conflict'
  | 'pinned-protected'
  | 'declared-incompatibility'
  | 'mc-version-mismatch'
  | 'loader-mismatch'
  | 'optimization-overlap'
  | 'config-overlap'
  | 'environment-mismatch';

export interface MergeConflictItem {
  id: string;
  kind: MergeConflictKind;
  severity: 'error' | 'warning' | 'info';
  title: string;
  detail: string;
  existingMod?: PackModEntry;
  incomingMod?: PackModEntry;
  recommendation: string;
}

export interface MergePlan {
  targetPackId: string;
  targetPackName: string;
  minecraftVersion: string;
  loader: ModLoader;
  sourceLabel: string;
  newMods: PackModEntry[];
  duplicates: Array<{ existing: PackModEntry; incoming: PackModEntry; sameVersion: boolean }>;
  versionConflicts: Array<{ existing: PackModEntry; incoming: PackModEntry; pinned: boolean }>;
  missingDependencies: Array<{ projectId: string; requiredByTitle: string }>;
  conflicts: MergeConflictItem[];
  recommendedAlternatives: Array<{ slug: string; reason: string }>;
}

const OPTIMIZATION_GROUPS: Array<{ name: string; slugs: string[]; recommendation: string }> = [
  {
    name: 'Rendering engine',
    slugs: ['sodium', 'rubidium', 'embeddium', 'optifine', 'optifabric'],
    recommendation: 'Keep only one primary rendering engine (Sodium on Fabric/NeoForge, Embeddium on Forge).',
  },
  {
    name: 'Shader pipeline',
    slugs: ['iris', 'oculus', 'optifine', 'optifabric'],
    recommendation: 'Keep Iris (with Sodium) or Oculus (with Embeddium); avoid combining multiple shader loaders.',
  },
  {
    name: 'Minimap',
    slugs: ['xaeros-minimap', 'journeymap', 'voxelmap'],
    recommendation: 'Multiple minimaps overlap HUD space and keybinds; consider disabling duplicates.',
  },
  {
    name: 'Recipe viewer',
    slugs: ['jei', 'rei', 'emi', 'roughly-enough-items'],
    recommendation: 'JEI/REI/EMI can overlap UI keybinds; EMI works well alone or alongside JEI.',
  },
  {
    name: 'World generation overhaul',
    slugs: ['terralith', 'biomes-o-plenty', 'oh-the-biomes-weve-gone', 'tectonic'],
    recommendation: 'Combining multiple biome/worldgen mods can alter biome rarity and increase chunk-gen load.',
  },
];

function normSlug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function planModpackMerge(
  basePack: Modpack,
  incomingMods: PackModEntry[],
  options: { sourceLabel?: string; isMultiplayer?: boolean } = {}
): MergePlan {
  const newMods: PackModEntry[] = [];
  const duplicates: MergePlan['duplicates'] = [];
  const versionConflicts: MergePlan['versionConflicts'] = [];
  const conflicts: MergeConflictItem[] = [];
  const recommendedAlternatives: MergePlan['recommendedAlternatives'] = [];

  const baseById = new Map<string, PackModEntry>();
  const baseBySlug = new Map<string, PackModEntry>();
  for (const m of basePack.mods) {
    baseById.set(m.projectId, m);
    baseBySlug.set(normSlug(m.slug), m);
  }

  const seenIncoming = new Set<string>();
  const combinedForChecks: PackModEntry[] = [...basePack.mods];

  for (const inc of incomingMods) {
    const key = inc.projectId || normSlug(inc.slug);
    if (seenIncoming.has(key)) continue;
    seenIncoming.add(key);

    const existing = baseById.get(inc.projectId) ?? baseBySlug.get(normSlug(inc.slug));
    if (existing) {
      const sameVersion = existing.versionId === inc.versionId || existing.versionNumber === inc.versionNumber;
      duplicates.push({ existing, incoming: inc, sameVersion });
      if (!sameVersion) {
        versionConflicts.push({ existing, incoming: inc, pinned: existing.pinned });
        conflicts.push({
          id: `ver:${existing.projectId}`,
          kind: existing.pinned ? 'pinned-protected' : 'version-conflict',
          severity: existing.pinned ? 'warning' : 'warning',
          title: existing.pinned
            ? `Pinned mod protected: ${existing.title}`
            : `Version mismatch: ${existing.title}`,
          detail: existing.pinned
            ? `Existing pack pins ${existing.title} at ${existing.versionNumber}; incoming has ${inc.versionNumber}. The pinned version will be kept unless you explicitly unpin it.`
            : `Existing pack uses ${existing.versionNumber}, while incoming source provides ${inc.versionNumber}.`,
          existingMod: existing,
          incomingMod: inc,
          recommendation: existing.pinned
            ? 'Keep pinned version.'
            : 'Choose whether to keep existing version or update to incoming version.',
        });
      }
      continue;
    }

    // MC version check
    if (
      inc.gameVersions.length > 0 &&
      !inc.gameVersions.includes(basePack.minecraftVersion)
    ) {
      conflicts.push({
        id: `mc:${inc.projectId}`,
        kind: 'mc-version-mismatch',
        severity: 'error',
        title: `Minecraft version mismatch: ${inc.title}`,
        detail: `${inc.title} targets ${inc.gameVersions.slice(0, 4).join(', ')}, not ${basePack.minecraftVersion}.`,
        incomingMod: inc,
        recommendation: `Fetch a ${basePack.minecraftVersion} build of ${inc.title} before launching.`,
      });
    }

    // Loader compatibility check
    if (
      inc.projectType !== 'resourcepack' &&
      inc.projectType !== 'shader' &&
      inc.loaders.length > 0 &&
      !inc.loaders.map((l) => l.toLowerCase()).includes(basePack.loader.toLowerCase())
    ) {
      conflicts.push({
        id: `loader:${inc.projectId}`,
        kind: 'loader-mismatch',
        severity: 'error',
        title: `Loader mismatch: ${inc.title}`,
        detail: `${inc.title} lists loaders [${inc.loaders.join(', ')}], incompatible with ${basePack.loader}.`,
        incomingMod: inc,
        recommendation: `Switch to a ${basePack.loader} port/alternative.`,
      });
    }

    // Client-only warning on multiplayer server packs
    if (
      (options.isMultiplayer || basePack.projectKind === 'multiplayer') &&
      inc.serverSide === 'unsupported' &&
      inc.clientSide !== 'unsupported'
    ) {
      conflicts.push({
        id: `env:${inc.projectId}`,
        kind: 'environment-mismatch',
        severity: 'info',
        title: `Client-only mod: ${inc.title}`,
        detail: `${inc.title} is marked client-only and should be excluded from dedicated server installs.`,
        incomingMod: inc,
        recommendation: 'MODX server exports will automatically exclude confirmed client-only mods.',
      });
    }

    newMods.push(inc);
    combinedForChecks.push(inc);
  }

  // Declared incompatibility checks
  const presentIds = new Set(combinedForChecks.map((m) => m.projectId));
  for (const mod of combinedForChecks) {
    for (const dep of mod.dependencies ?? []) {
      if (dep.dependency_type === 'incompatible' && dep.project_id && presentIds.has(dep.project_id)) {
        const other = combinedForChecks.find((x) => x.projectId === dep.project_id);
        const pairKey = [mod.projectId, dep.project_id].sort().join('::');
        if (!conflicts.some((c) => c.id === `incomp:${pairKey}`)) {
          conflicts.push({
            id: `incomp:${pairKey}`,
            kind: 'declared-incompatibility',
            severity: 'error',
            title: `Declared incompatibility: ${mod.title} ↔ ${other?.title ?? dep.project_id}`,
            detail: `${mod.title} declares ${other?.title ?? dep.project_id} as incompatible in provider metadata.`,
            existingMod: other,
            incomingMod: mod,
            recommendation: 'Deselect one of the incompatible mods before applying the merge.',
          });
        }
      }
    }
  }

  // Overlapping optimization / config / gameplay groups
  for (const group of OPTIMIZATION_GROUPS) {
    const matched = combinedForChecks.filter((m) =>
      group.slugs.some((s) => normSlug(m.slug) === normSlug(s))
    );
    const hasIncoming = matched.some((m) => newMods.some((n) => n.projectId === m.projectId));
    if (matched.length >= 2 && hasIncoming) {
      const isOpt = group.name === 'Rendering engine' || group.name === 'Shader pipeline';
      conflicts.push({
        id: `overlap:${normSlug(group.name)}`,
        kind: isOpt ? 'optimization-overlap' : 'config-overlap',
        severity: isOpt ? 'warning' : 'info',
        title: `Overlapping ${group.name.toLowerCase()}`,
        detail: `Found: ${matched.map((m) => m.title).join(', ')}.`,
        recommendation: group.recommendation,
      });
      recommendedAlternatives.push({
        slug: matched[0].slug,
        reason: group.recommendation,
      });
    }
  }

  // Missing required dependencies (not present in either base or incoming)
  const missingDependencies: MergePlan['missingDependencies'] = [];
  const missingSeen = new Set<string>();
  for (const inc of newMods) {
    for (const dep of inc.dependencies ?? []) {
      if (dep.dependency_type === 'required' && dep.project_id && !presentIds.has(dep.project_id)) {
        if (!missingSeen.has(dep.project_id)) {
          missingSeen.add(dep.project_id);
          missingDependencies.push({
            projectId: dep.project_id,
            requiredByTitle: inc.title,
          });
        }
      }
    }
  }

  return {
    targetPackId: basePack.id,
    targetPackName: basePack.name,
    minecraftVersion: basePack.minecraftVersion,
    loader: basePack.loader,
    sourceLabel: options.sourceLabel ?? 'Merged source',
    newMods,
    duplicates,
    versionConflicts,
    missingDependencies,
    conflicts,
    recommendedAlternatives,
  };
}

export function applyModpackMerge(
  basePack: Modpack,
  plan: MergePlan,
  selectedIncomingIds: Set<string>,
  versionOverrides: Record<string, 'keep-existing' | 'use-incoming'> = {}
): Modpack {
  const snapshot = {
    id: `snap-merge-${Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
    description: `Before merging "${plan.sourceLabel}"`,
    minecraftVersion: basePack.minecraftVersion,
    loader: basePack.loader,
    mods: basePack.mods.map((m) => ({ ...m })),
  };

  // Start with existing mods intact — never silently remove or overwrite pinned mods
  const nextMods: PackModEntry[] = basePack.mods.map((existing) => {
    const conflict = plan.versionConflicts.find((vc) => vc.existing.projectId === existing.projectId);
    if (
      conflict &&
      !existing.pinned &&
      versionOverrides[existing.projectId] === 'use-incoming'
    ) {
      return { ...conflict.incoming };
    }
    return { ...existing };
  });

  for (const inc of plan.newMods) {
    if (!selectedIncomingIds.has(inc.projectId)) continue;
    nextMods.push({ ...inc });
  }

  return {
    ...basePack,
    mods: nextMods,
    snapshots: [snapshot, ...basePack.snapshots].slice(0, 20),
    validationStatus: 'unresolved',
    updatedAt: new Date().toISOString(),
  };
}
