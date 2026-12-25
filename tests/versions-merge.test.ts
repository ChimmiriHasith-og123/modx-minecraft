import { describe, expect, it } from 'vitest';
import {
  applyModpackMerge,
  classifyMinecraftVersion,
  extractForgeVersionsForMc,
  extractNeoForgeVersionsForMc,
  filterDiscoveredVersions,
  getHostingProvider,
  HARDWARE_PRESETS,
  mergeDiscoveredVersions,
  planModpackMerge,
  type Modpack,
  type PackModEntry,
} from '../packages/core/index.ts';

function makeMod(overrides: Partial<PackModEntry>): PackModEntry {
  return {
    projectId: overrides.projectId ?? 'mr-id',
    slug: overrides.slug ?? 'example-mod',
    title: overrides.title ?? 'Example Mod',
    author: overrides.author ?? 'Author',
    iconUrl: null,
    projectType: overrides.projectType ?? 'mod',
    categories: overrides.categories ?? [],
    provider: overrides.provider ?? 'modrinth',
    versionId: overrides.versionId ?? 'v1',
    versionNumber: overrides.versionNumber ?? '1.0.0',
    versionType: 'release',
    fileName: overrides.fileName ?? 'example.jar',
    fileSize: overrides.fileSize ?? 100000,
    downloadUrl: overrides.downloadUrl ?? 'https://cdn.modrinth.com/data/example.jar',
    hashes: {},
    clientSide: overrides.clientSide ?? 'required',
    serverSide: overrides.serverSide ?? 'required',
    enabled: true,
    pinned: overrides.pinned ?? false,
    installedAs: overrides.installedAs ?? 'user',
    requiredBy: [],
    dependencies: overrides.dependencies ?? [],
    compatibilityStatus: 'metadata-compatible',
    gameVersions: overrides.gameVersions ?? ['1.21.4'],
    loaders: overrides.loaders ?? ['fabric'],
  };
}

function makePack(mods: PackModEntry[], overrides: Partial<Modpack> = {}): Modpack {
  return {
    id: 'pack-1',
    name: 'Base Pack',
    description: 'Test pack',
    minecraftVersion: '1.21.4',
    loader: 'fabric',
    tags: [],
    archived: false,
    favorite: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    hardwareProfile: HARDWARE_PRESETS[1],
    mods,
    snapshots: [],
    validationStatus: 'metadata-compatible',
    ...overrides,
  };
}

describe('Minecraft Version Discovery', () => {
  it('sorts versions semantically descending and separates releases from snapshots/pre-releases', () => {
    const catalog = mergeDiscoveredVersions({
      mojangVersions: [
        { id: '1.7.10', type: 'release', releaseTime: '2014-06-26T00:00:00Z' },
        { id: '1.20.4', type: 'release', releaseTime: '2023-12-07T00:00:00Z' },
        { id: '1.21.11', type: 'release', releaseTime: '2026-02-01T00:00:00Z' },
        { id: '1.21.4', type: 'release', releaseTime: '2024-12-03T00:00:00Z' },
        { id: '1.21.5-pre1', type: 'snapshot', releaseTime: '2025-03-01T00:00:00Z' },
        { id: '25w02a', type: 'snapshot', releaseTime: '2025-01-08T00:00:00Z' },
      ],
      modrinthVersions: [
        { version: '1.21.4', version_type: 'release', date: '2024-12-03T00:00:00Z' },
        { version: '1.20.4', version_type: 'release', date: '2023-12-07T00:00:00Z' },
      ],
    });

    expect(catalog.staleFallback).toBe(false);
    expect(catalog.sources.mojang).toBe(true);
    expect(catalog.sources.modrinth).toBe(true);

    const stable = filterDiscoveredVersions(catalog.versions);
    expect(stable.map((v) => v.id)).toEqual(['1.21.11', '1.21.4', '1.20.4', '1.7.10']);
    // Distinguishes vanilla-only vs mod-catalog supported versions
    expect(stable.find((v) => v.id === '1.21.11')?.modCatalogSupported).toBe(false);
    expect(stable.find((v) => v.id === '1.21.4')?.modCatalogSupported).toBe(true);

    const withSnapshots = filterDiscoveredVersions(catalog.versions, {
      includeSnapshots: true,
      includePreReleases: true,
    });
    expect(withSnapshots.some((v) => v.id === '25w02a')).toBe(true);
    expect(withSnapshots.some((v) => v.id === '1.21.5-pre1')).toBe(true);
  });

  it('falls back safely when all providers are unavailable and preserves existing custom version', () => {
    const fallback = mergeDiscoveredVersions({});
    expect(fallback.staleFallback).toBe(true);
    expect(fallback.versions.length).toBeGreaterThan(5);

    const filtered = filterDiscoveredVersions(fallback.versions, { ensureVersion: '1.14.4-custom' });
    expect(filtered[0].id).toBe('1.14.4-custom');
  });

  it('classifies releases, pre-releases, snapshots, and extracts Forge/NeoForge loader builds', () => {
    expect(classifyMinecraftVersion('1.21.4')).toBe('release');
    expect(classifyMinecraftVersion('1.21.5-rc1')).toBe('pre-release');
    expect(classifyMinecraftVersion('25w08a')).toBe('snapshot');

    const forge = extractForgeVersionsForMc(
      { promos: { '1.20.1-recommended': '47.3.0', '1.20.1-latest': '47.3.12' } },
      '1.20.1'
    );
    expect(forge).toHaveLength(2);
    expect(forge[0].stable).toBe(true);

    const neoforge = extractNeoForgeVersionsForMc(['21.4.10-beta', '21.4.25', '20.6.119'], '1.21.4');
    expect(neoforge.map((v) => v.version)).toEqual(['21.4.25', '21.4.10-beta']);
  });
});

describe('Intelligent Modpack Merging', () => {
  it('detects duplicates, protects pinned versions, flags overlaps, incompatibilities, and missing deps', () => {
    const base = makePack([
      makeMod({ projectId: 'sodium', slug: 'sodium', title: 'Sodium', versionId: 's-1', versionNumber: '0.6.0', pinned: true }),
      makeMod({ projectId: 'lithium', slug: 'lithium', title: 'Lithium', versionId: 'l-1', versionNumber: '0.14.0' }),
    ]);

    const incoming: PackModEntry[] = [
      // Version conflict against pinned Sodium — must be protected
      makeMod({ projectId: 'sodium', slug: 'sodium', title: 'Sodium', versionId: 's-2', versionNumber: '0.6.5' }),
      // Overlapping renderer (OptiFine) — must be flagged
      makeMod({ projectId: 'optifine', slug: 'optifine', title: 'OptiFine', versionId: 'o-1', versionNumber: '1.0' }),
      // Valid new mod with missing dependency & wrong MC version warning test
      makeMod({
        projectId: 'create',
        slug: 'create',
        title: 'Create',
        dependencies: [
          { project_id: 'fabric-api', version_id: null, file_name: null, dependency_type: 'required' },
          { project_id: 'lithium', version_id: null, file_name: null, dependency_type: 'incompatible' },
        ],
      }),
      // Wrong loader
      makeMod({ projectId: 'forge-only', slug: 'forge-only', title: 'ForgeOnly', loaders: ['forge'] }),
    ];

    const plan = planModpackMerge(base, incoming, { sourceLabel: 'Adventure Pack' });
    expect(plan.duplicates).toHaveLength(1);
    expect(plan.versionConflicts[0].pinned).toBe(true);
    expect(plan.conflicts.some((c) => c.kind === 'pinned-protected')).toBe(true);
    expect(plan.conflicts.some((c) => c.kind === 'optimization-overlap')).toBe(true);
    expect(plan.conflicts.some((c) => c.kind === 'declared-incompatibility')).toBe(true);
    expect(plan.conflicts.some((c) => c.kind === 'loader-mismatch')).toBe(true);
    expect(plan.missingDependencies[0].projectId).toBe('fabric-api');

    // Apply merge — pinned Sodium must NOT be overwritten even if caller passes use-incoming
    const merged = applyModpackMerge(base, plan, new Set(['create']), { sodium: 'use-incoming' });
    expect(merged.mods.find((m) => m.projectId === 'sodium')?.versionId).toBe('s-1');
    expect(merged.mods.some((m) => m.projectId === 'create')).toBe(true);
    expect(merged.mods.some((m) => m.projectId === 'forge-only')).toBe(false);
    // Automatic rollback snapshot created before merging
    expect(merged.snapshots).toHaveLength(1);
    expect(merged.snapshots[0].mods).toHaveLength(2);
  });

  it('includes MCServerHosting without fabricated resource caps', () => {
    const info = getHostingProvider('mcserverhosting');
    expect(info.publishedFreeRamMB).toBeNull();
    expect(info.publishedStorageGB).toBeNull();
    expect(info.officialApi).toBe('unknown');
  });
});
