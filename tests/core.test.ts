import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  buildModrinthIndex,
  compareModpacks,
  diagnoseCrashLog,
  evaluateCompatibilityRules,
  exportMrpackBlob,
  generateModxLockfile,
  inspectJarMetadata,
  inspectMrpackArchive,
  parseJsonManifestText,
  redactSensitiveLogData,
  resolveModpack,
  splitPackForMultiplayer,
  type Modpack,
  type ModProjectSummary,
  type ModVersion,
  type PackModEntry,
  type ResolverProvider,
} from '../packages/core/index.ts';

function makeEntry(overrides: Partial<PackModEntry>): PackModEntry {
  return {
    projectId: 'proj-a',
    slug: 'mod-a',
    title: 'Mod A',
    author: 'Tester',
    iconUrl: null,
    projectType: 'mod',
    categories: ['utility'],
    provider: 'modrinth',
    versionId: 'ver-a1',
    versionNumber: '1.0.0',
    versionType: 'release',
    fileName: 'mod-a-1.0.0.jar',
    fileSize: 102400,
    downloadUrl: 'https://cdn.modrinth.com/data/proj-a/versions/ver-a1/mod-a-1.0.0.jar',
    hashes: { sha1: 'aaa', sha512: 'bbb' },
    clientSide: 'required',
    serverSide: 'required',
    enabled: true,
    pinned: false,
    installedAs: 'user',
    requiredBy: [],
    dependencies: [],
    compatibilityStatus: 'metadata-compatible',
    gameVersions: ['1.21.1'],
    loaders: ['fabric'],
    ...overrides,
  };
}

function makePack(mods: PackModEntry[]): Modpack {
  return {
    id: 'pack-test',
    name: 'Test Pack',
    description: 'Unit test pack',
    minecraftVersion: '1.21.1',
    loader: 'fabric',
    tags: [],
    archived: false,
    favorite: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    hardwareProfile: {
      id: 'low-end-pc',
      name: 'Low-end PC',
      deviceType: 'low-end-pc',
      systemRamMB: 4096,
      allocatedRamMB: 2048,
      priority: 'max-performance',
    },
    mods,
    snapshots: [],
  };
}

describe('@modx/core dependency resolver', () => {
  it('resolves recursive required dependencies deterministically', async () => {
    const projects: Record<string, ModProjectSummary> = {
      libX: {
        id: 'libX',
        slug: 'lib-x',
        title: 'Lib X',
        description: '',
        author: 'Dev',
        project_type: 'mod',
        categories: ['library'],
        client_side: 'required',
        server_side: 'required',
        downloads: 1000,
        follows: 10,
        icon_url: null,
        provider: 'modrinth',
      },
      libY: {
        id: 'libY',
        slug: 'lib-y',
        title: 'Lib Y',
        description: '',
        author: 'Dev',
        project_type: 'mod',
        categories: ['library'],
        client_side: 'required',
        server_side: 'required',
        downloads: 500,
        follows: 5,
        icon_url: null,
        provider: 'modrinth',
      },
    };
    const versions: Record<string, ModVersion[]> = {
      libX: [
        {
          id: 'lx-1',
          project_id: 'libX',
          name: 'Lib X 1.0',
          version_number: '1.0.0',
          date_published: '2026-01-01T00:00:00Z',
          downloads: 500,
          version_type: 'release',
          files: [{ hashes: { sha1: '1', sha512: '2' }, url: 'https://cdn.modrinth.com/lx.jar', filename: 'lx.jar', primary: true, size: 1000 }],
          dependencies: [{ project_id: 'libY', version_id: null, file_name: null, dependency_type: 'required' }],
          game_versions: ['1.21.1'],
          loaders: ['fabric'],
          provider: 'modrinth',
        },
      ],
      libY: [
        {
          id: 'ly-1',
          project_id: 'libY',
          name: 'Lib Y 1.0',
          version_number: '1.0.0',
          date_published: '2026-01-01T00:00:00Z',
          downloads: 500,
          version_type: 'release',
          files: [{ hashes: { sha1: '3', sha512: '4' }, url: 'https://cdn.modrinth.com/ly.jar', filename: 'ly.jar', primary: true, size: 800 }],
          dependencies: [],
          game_versions: ['1.21.1'],
          loaders: ['fabric'],
          provider: 'modrinth',
        },
      ],
    };

    const mockProvider: ResolverProvider = {
      getProject: async (id) => projects[id] ?? null,
      getVersions: async (id) => versions[id] ?? [],
    };

    const modA = makeEntry({
      dependencies: [{ project_id: 'libX', version_id: null, file_name: null, dependency_type: 'required' }],
    });

    const result = await resolveModpack({ minecraftVersion: '1.21.1', loader: 'fabric', mods: [modA] }, mockProvider);
    expect(result.status).toBe('metadata-compatible');
    expect(result.addedDependencies.map((d) => d.projectId).sort()).toEqual(['libX', 'libY']);
    expect(result.conflicts).toHaveLength(0);
  });

  it('detects declared incompatibilities and community rules', async () => {
    const mockProvider: ResolverProvider = {
      getProject: async () => null,
      getVersions: async () => [],
    };
    const sodium = makeEntry({ projectId: 's1', slug: 'sodium', title: 'Sodium' });
    const optifabric = makeEntry({
      projectId: 'o1',
      slug: 'optifabric',
      title: 'OptiFabric',
      dependencies: [{ project_id: 's1', version_id: null, file_name: null, dependency_type: 'incompatible' }],
    });
    const res = await resolveModpack(
      { minecraftVersion: '1.21.1', loader: 'fabric', mods: [sodium, optifabric] },
      mockProvider
    );
    expect(res.status).toBe('known-conflict');
    expect(res.conflicts.some((c) => c.type === 'declared-incompatibility')).toBe(true);
    expect(res.conflicts.some((c) => c.type === 'community-rule')).toBe(true);
  });

  it('handles circular dependencies safely without infinite recursion', async () => {
    const mockProvider: ResolverProvider = {
      getProject: async () => null,
      getVersions: async () => [],
    };
    const a = makeEntry({
      projectId: 'a',
      slug: 'a',
      title: 'A',
      dependencies: [{ project_id: 'b', version_id: null, file_name: null, dependency_type: 'required' }],
    });
    const b = makeEntry({
      projectId: 'b',
      slug: 'b',
      title: 'B',
      dependencies: [{ project_id: 'a', version_id: null, file_name: null, dependency_type: 'required' }],
    });
    const res = await resolveModpack({ minecraftVersion: '1.21.1', loader: 'fabric', mods: [a, b] }, mockProvider);
    expect(res.resolvedMods).toHaveLength(2);
    expect(res.conflicts.every((c) => c.severity !== 'error')).toBe(true);
  });

  it('evaluates compatibility DB rules properly', () => {
    const hits = evaluateCompatibilityRules(['sodium', 'embeddium'], '1.21.1', 'neoforge');
    expect(hits.some((r) => r.id === 'sodium-embeddium-redundancy')).toBe(true);
  });
});

describe('@modx/core exporters & importers', () => {
  it('generates a valid .mrpack archive and round-trips through importer', async () => {
    const pack = makePack([makeEntry({ projectId: 'sod', slug: 'sodium', title: 'Sodium', fileName: 'sodium.jar' })]);
    const idx = buildModrinthIndex(pack, 'full');
    expect(idx.valid).toBe(true);
    const { uint8 } = await exportMrpackBlob(pack, 'full');
    const inspected = await inspectMrpackArchive(uint8);
    expect(inspected.format).toBe('mrpack');
    expect(inspected.minecraftVersionHint).toBe('1.21.1');
    expect(inspected.loaderHint).toBe('fabric');
    expect(inspected.items).toHaveLength(1);
    expect(inspected.items[0].fileName).toBe('sodium.jar');
  });

  it('produces reproducible lockfiles and parses them back', () => {
    const pack = makePack([makeEntry({ projectId: 'b', slug: 'b' }), makeEntry({ projectId: 'a', slug: 'a' })]);
    const lock = generateModxLockfile(pack);
    expect(lock.entries.map((e) => e.projectId)).toEqual(['a', 'b']);
    const parsed = parseJsonManifestText(JSON.stringify(lock));
    expect(parsed.format).toBe('modx-lock');
    expect(parsed.items).toHaveLength(2);
  });

  it('safely inspects fabric.mod.json inside a JAR archive without code execution', async () => {
    const zip = new JSZip();
    zip.file(
      'fabric.mod.json',
      JSON.stringify({ id: 'samplemod', name: 'Sample Mod', version: '2.1.0', depends: { 'fabric-api': '*' } })
    );
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const inspected = await inspectJarMetadata(bytes);
    expect(inspected.format).toBe('jar');
    expect(inspected.loaderHint).toBe('fabric');
    expect(inspected.items[0].identifier).toBe('samplemod');
    expect(inspected.items[0].rawDependencies).toEqual(['fabric-api']);
  });
});

describe('@modx/core diagnostics & redaction', () => {
  it('redacts personal paths, tokens, emails, and IP addresses', () => {
    const raw =
      'Setting user: SteveTest\nPath: C:\\Users\\Alice\\AppData\\Roaming\\.minecraft\nIP: 192.168.1.42\naccessToken=secret12345';
    const res = redactSensitiveLogData(raw);
    expect(res.redactedText).not.toContain('SteveTest');
    expect(res.redactedText).not.toContain('Alice');
    expect(res.redactedText).not.toContain('192.168.1.42');
    expect(res.redactedText).not.toContain('secret12345');
    expect(res.redactionCount).toBeGreaterThanOrEqual(4);
  });

  it('detects OutOfMemoryError and Fabric ModResolutionException', () => {
    const log = `Minecraft Version: 1.21.1\nFabric Loader 0.16.10\nMod 'Example Mod' (examplemod) requires version 0.100.0 or later of fabric-api\njava.lang.OutOfMemoryError: Java heap space`;
    const diag = diagnoseCrashLog(log);
    expect(diag.detectedLoader).toBe('fabric');
    expect(diag.detectedMcVersion).toBe('1.21.1');
    expect(diag.issues.some((i) => i.category === 'Dependency Resolution')).toBe(true);
    expect(diag.issues.some((i) => i.category === 'Memory')).toBe(true);
  });
});

describe('@modx/core multiplayer sync & comparison', () => {
  it('preserves shared gameplay mods while excluding heavy client visuals on low-RAM Android', () => {
    const shared = makeEntry({ projectId: 'core1', slug: 'twilight', title: 'Adventure Mod' });
    const heavyVisual = makeEntry({
      projectId: 'dh',
      slug: 'distanthorizons',
      title: 'Distant Horizons',
      clientSide: 'optional',
      serverSide: 'unsupported',
    });
    const pack = makePack([shared, heavyVisual]);
    const split = splitPackForMultiplayer(pack, [
      { id: 'pc', nickname: 'PC', platform: 'windows', systemRamMB: 16384, allocatedRamMB: 6144, hardwareTier: 'high-end-pc', preferVisuals: true },
      { id: 'android', nickname: 'Phone', platform: 'android-launcher', systemRamMB: 4096, allocatedRamMB: 1792, hardwareTier: 'android-launcher', preferVisuals: false },
    ]);
    expect(split.sharedRequired).toHaveLength(1);
    expect(split.playerRecommendations[0].includedMods).toHaveLength(2);
    expect(split.playerRecommendations[1].includedMods).toHaveLength(1);
    expect(split.playerRecommendations[1].excludedOptionalMods[0].slug).toBe('distanthorizons');
  });

  it('computes accurate pack diffs', () => {
    const left = makePack([makeEntry({ projectId: 'a', versionId: '1', versionNumber: '1.0' })]);
    const right = makePack([
      makeEntry({ projectId: 'a', versionId: '2', versionNumber: '2.0' }),
      makeEntry({ projectId: 'b', slug: 'b', title: 'B' }),
    ]);
    const diff = compareModpacks(left, right);
    expect(diff.extraInRight).toHaveLength(1);
    expect(diff.versionMismatches).toHaveLength(1);
  });
});
