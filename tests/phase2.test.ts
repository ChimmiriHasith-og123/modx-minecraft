import { describe, expect, it } from 'vitest';
import {
  areVerifiedCrossProviderDuplicates,
  buildAdaptiveJourneyChapters,
  buildModrinthIndex,
  buildPortableGuideBundle,
  buildVanillaDatapackFiles,
  diagnoseCrashLog,
  exportOfflineHtmlGuide,
  getNextStepRecommendations,
  groupUnifiedResults,
  inspectJarMetadata,
  normalizeCurseForgeFile,
  normalizeCurseForgeMod,
  resolveModpack,
  validateGuideBundle,
  type Modpack,
  type ModProjectSummary,
  type ModVersion,
  type PackModEntry,
  type ResolverProvider,
} from '../packages/core/index.ts';
import JSZip from 'jszip';

function makeEntry(overrides: Partial<PackModEntry> & { projectId: string; title?: string }): PackModEntry {
  return {
    slug: overrides.projectId.toLowerCase(),
    title: overrides.title ?? overrides.projectId,
    author: 'TestAuthor',
    iconUrl: null,
    projectType: 'mod',
    categories: ['utility'],
    provider: 'modrinth',
    versionId: `${overrides.projectId}-v1`,
    versionNumber: 'mc1.21.1-build.42+nonsemver',
    versionType: 'release',
    fileName: `${overrides.projectId}.jar`,
    fileSize: 102400,
    downloadUrl: `https://cdn.modrinth.com/${overrides.projectId}.jar`,
    hashes: { sha1: 'a'.repeat(40), sha512: 'b'.repeat(128) },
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

describe('CurseForge normalization & cross-provider dedup', () => {
  it('normalizes CurseForge mod & file payloads including restricted downloads', () => {
    const rawMod = {
      id: 238222,
      name: 'Just Enough Items (JEI)',
      slug: 'jei',
      summary: 'View items and recipes',
      classId: 6,
      downloadCount: 300000000,
      thumbsUpCount: 5000,
      allowModDistribution: false,
      authors: [{ name: 'mezz' }],
      categories: [{ slug: 'utility' }],
      latestFilesIndexes: [{ gameVersion: '1.21.1', modLoader: 6, fileId: 999 }],
      links: { websiteUrl: 'https://www.curseforge.com/minecraft/mc-mods/jei' },
    };
    const norm = normalizeCurseForgeMod(rawMod);
    expect(norm.id).toBe('cf:238222');
    expect(norm.provider).toBe('curseforge');
    expect(norm.loaders).toContain('neoforge');
    expect(norm.distributionRestricted).toBe(true);

    const file = normalizeCurseForgeFile({
      id: 999,
      modId: 238222,
      displayName: 'jei-1.21.1-19.0.0.jar',
      fileName: 'jei-1.21.1-19.0.0.jar',
      releaseType: 1,
      fileLength: 1400000,
      downloadUrl: null,
      gameVersions: ['1.21.1', 'NeoForge'],
      dependencies: [{ modId: 12345, relationType: 3 }],
      hashes: [{ algo: 1, value: 'deadbeef' }],
    });
    expect(file.distributionRestricted).toBe(true);
    expect(file.dependencies[0]?.project_id).toBe('cf:12345');
    expect(file.dependencies[0]?.dependency_type).toBe('required');
    expect(file.files[0]?.hashes.sha1).toBe('deadbeef');
  });

  it('never merges unrelated projects solely by display title', () => {
    const a: ModProjectSummary = {
      id: 'modrinth-a',
      slug: 'better-hud',
      title: 'Better HUD',
      description: '',
      author: 'Alice',
      project_type: 'mod',
      categories: [],
      client_side: 'required',
      server_side: 'unsupported',
      downloads: 100,
      follows: 10,
      icon_url: null,
      provider: 'modrinth',
    };
    const b: ModProjectSummary = {
      ...a,
      id: 'cf:999',
      slug: 'better-hud-plus',
      author: 'Bob',
      provider: 'curseforge',
    };
    expect(areVerifiedCrossProviderDuplicates(a, b).matched).toBe(false);
    expect(groupUnifiedResults([a, b]).length).toBe(2);
  });

  it('groups verified duplicates matching slug + author across providers', () => {
    const mr: ModProjectSummary = {
      id: 'AANobbMI',
      slug: 'sodium',
      title: 'Sodium',
      description: '',
      author: 'jellysquid3',
      project_type: 'mod',
      categories: ['optimization'],
      client_side: 'required',
      server_side: 'unsupported',
      downloads: 1000,
      follows: 100,
      icon_url: null,
      provider: 'modrinth',
    };
    const cf: ModProjectSummary = {
      ...mr,
      id: 'cf:394468',
      provider: 'curseforge',
    };
    const grouped = groupUnifiedResults([cf, mr]);
    expect(grouped.length).toBe(1);
    expect(grouped[0].primary.provider).toBe('modrinth');
    expect(grouped[0].alternates[0].provider).toBe('curseforge');
  });
});

describe('Dependency resolver stress tests', () => {
  it('detects cross-provider duplicate mods in the same pack', async () => {
    const provider: ResolverProvider = {
      getProject: async () => null,
      getVersions: async () => [],
    };
    const res = await resolveModpack(
      {
        minecraftVersion: '1.21.1',
        loader: 'fabric',
        mods: [
          makeEntry({ projectId: 'AANobbMI', slug: 'sodium', author: 'jellysquid3', provider: 'modrinth' }),
          makeEntry({ projectId: 'cf:394468', slug: 'sodium', author: 'jellysquid3', provider: 'curseforge' }),
        ],
      },
      provider
    );
    expect(res.status).toBe('known-conflict');
    expect(res.conflicts.some((c) => c.title.includes('Cross-provider duplicate'))).toBe(true);
  });

  it('handles non-semver versions and large dependency graphs without error', async () => {
    const projects = new Map<string, ModProjectSummary>();
    const versions = new Map<string, ModVersion[]>();
    for (let i = 0; i < 40; i++) {
      const id = `lib-${i}`;
      projects.set(id, {
        id,
        slug: id,
        title: `Library ${i}`,
        description: '',
        author: 'StressAuthor',
        project_type: 'mod',
        categories: ['library'],
        client_side: 'required',
        server_side: 'required',
        downloads: 1000,
        follows: 10,
        icon_url: null,
        provider: 'modrinth',
      });
      versions.set(id, [
        {
          id: `${id}-v1`,
          project_id: id,
          name: `Release ${i}`,
          version_number: `2026w${i}a-custom`,
          date_published: '2026-01-01T00:00:00Z',
          downloads: 100,
          version_type: 'release',
          files: [{ url: `https://cdn.modrinth.com/${id}.jar`, filename: `${id}.jar`, primary: true, size: 1000, hashes: { sha1: 'c'.repeat(40) } }],
          dependencies: i < 39 ? [{ project_id: `lib-${i + 1}`, version_id: null, file_name: null, dependency_type: 'required' }] : [],
          game_versions: ['1.21.1'],
          loaders: ['fabric'],
          provider: 'modrinth',
        },
      ]);
    }
    const provider: ResolverProvider = {
      getProject: async (id) => projects.get(id) ?? null,
      getVersions: async (id) => versions.get(id) ?? [],
    };
    const res = await resolveModpack(
      {
        minecraftVersion: '1.21.1',
        loader: 'fabric',
        maxDepth: 50,
        maxNodes: 100,
        mods: [makeEntry({ projectId: 'root', dependencies: [{ project_id: 'lib-0', version_id: null, file_name: null, dependency_type: 'required' }] })],
      },
      provider
    );
    expect(res.status).toBe('metadata-compatible');
    expect(res.resolvedMods.length).toBe(41);
  });

  it('survives provider outages by marking missing dependencies unresolved', async () => {
    const failingProvider: ResolverProvider = {
      getProject: async () => {
        throw new Error('Upstream 503');
      },
      getVersions: async () => {
        throw new Error('Upstream 503');
      },
    };
    const res = await resolveModpack(
      {
        minecraftVersion: '1.21.1',
        loader: 'fabric',
        mods: [makeEntry({ projectId: 'mod-a', dependencies: [{ project_id: 'missing-lib', version_id: null, file_name: null, dependency_type: 'required' }] })],
      },
      failingProvider
    );
    expect(res.status).toBe('unresolved');
    expect(res.unresolvedDependencies.length).toBe(1);
  });

  it('flags loader and Minecraft version mismatches strictly', async () => {
    const provider: ResolverProvider = { getProject: async () => null, getVersions: async () => [] };
    const res = await resolveModpack(
      {
        minecraftVersion: '1.21.1',
        loader: 'fabric',
        mods: [makeEntry({ projectId: 'forge-mod', gameVersions: ['1.20.1'], loaders: ['forge'] })],
      },
      provider
    );
    expect(res.status).toBe('known-conflict');
    expect(res.conflicts.some((c) => c.type === 'mc-version-mismatch')).toBe(true);
    expect(res.conflicts.some((c) => c.type === 'loader-mismatch')).toBe(true);
  });

  it('flags restricted CurseForge downloads honestly in explanations and excludes missing URLs from .mrpack', async () => {
    const entry = makeEntry({
      projectId: 'cf:238222',
      provider: 'curseforge',
      downloadUrl: '',
      distributionRestricted: true,
    });
    const res = await resolveModpack(
      { minecraftVersion: '1.21.1', loader: 'fabric', mods: [entry] },
      { getProject: async () => null, getVersions: async () => [] }
    );
    expect(res.explanations.some((e) => e.toLowerCase().includes('restricts direct automated downloads'))).toBe(true);

    const pack: Modpack = {
      id: 'p1',
      name: 'Mixed Pack',
      description: '',
      minecraftVersion: '1.21.1',
      loader: 'fabric',
      tags: [],
      archived: false,
      favorite: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      hardwareProfile: { id: 'mid', name: 'Mid', deviceType: 'mid-range-pc', systemRamMB: 16384, allocatedRamMB: 4096, priority: 'balanced' },
      mods: [entry],
      snapshots: [],
    };
    const index = buildModrinthIndex(pack, 'full');
    expect(index.warnings.some((w) => w.includes('excluded'))).toBe(true);
  });
});

describe('Knowledge Engine, Guide Bundle & Datapack Export', () => {
  const samplePack: Modpack = {
    id: 'pack-tech',
    name: 'Clockwork <Script>',
    description: 'Automation + exploration pack',
    minecraftVersion: '1.21.1',
    loader: 'neoforge',
    tags: ['tech'],
    archived: false,
    favorite: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    hardwareProfile: { id: 'mid', name: 'Mid', deviceType: 'mid-range-pc', systemRamMB: 16384, allocatedRamMB: 4096, priority: 'balanced' },
    mods: [
      makeEntry({ projectId: 'create', slug: 'create', title: 'Create', categories: ['technology', 'automation'], loaders: ['neoforge'] }),
      makeEntry({ projectId: 'jei', slug: 'jei', title: 'JEI', categories: ['utility'], loaders: ['neoforge'] }),
      makeEntry({ projectId: 'terralith', slug: 'terralith', title: 'Terralith', categories: ['worldgen'], loaders: ['neoforge'] }),
    ],
    snapshots: [],
  };

  it('builds adaptive branches, validates guide bundle schema, escapes HTML, and generates safe datapack', () => {
    const chapters = buildAdaptiveJourneyChapters(samplePack);
    expect(chapters.some((c) => c.path === 'engineering')).toBe(true);
    expect(chapters.some((c) => c.path === 'exploration')).toBe(true);

    const next = getNextStepRecommendations(chapters, new Set(), 'engineering');
    expect(next.length).toBeGreaterThan(0);

    const bundle = buildPortableGuideBundle(samplePack, ['obj-verify-launch']);
    expect(bundle.detectedEcosystem.recipeViewers).toContain('JEI (Just Enough Items)');
    expect(validateGuideBundle(bundle).valid).toBe(true);
    expect(validateGuideBundle({ schemaVersion: '9.9.9' }).valid).toBe(false);

    const html = exportOfflineHtmlGuide(bundle);
    expect(html).not.toContain('<Script>');
    expect(html).toContain('&lt;Script&gt;');

    const dpFiles = buildVanillaDatapackFiles(bundle);
    expect(JSON.parse(dpFiles['pack.mcmeta']).pack.pack_format).toBe(48);
    expect(dpFiles['data/modx_guide/function/give_journal.mcfunction']).toContain('give @s minecraft:written_book');
  });
});

describe('Security: crash diagnostics & malicious archive checks', () => {
  it('diagnoses OutOfMemoryError and Mixin failures with evidence', () => {
    const out = diagnoseCrashLog(
      'java.lang.OutOfMemoryError: Java heap space\norg.spongepowered.asm.mixin.transformer.throwables.MixinTransformerError: failed applying mixin'
    );
    expect(out.issues.some((i) => i.title.toLowerCase().includes('memory'))).toBe(true);
    expect(out.issues.some((i) => i.title.toLowerCase().includes('mixin'))).toBe(true);
  });

  it('rejects JAR/ZIP with unsafe path traversal entries', async () => {
    const zip = new JSZip();
    zip.file('../evil.txt', 'nope');
    const buf = await zip.generateAsync({ type: 'uint8array' });
    const inspected = await inspectJarMetadata(buf);
    expect(inspected.errors.length).toBeGreaterThan(0);
  });
});
