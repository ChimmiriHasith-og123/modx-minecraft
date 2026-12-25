import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  HOSTING_PROVIDERS,
  MCSRVR_IDENTIFICATION_NOTE,
  createDefaultServerProfile,
  diagnoseServerPerformance,
  evaluateHostingCompatibility,
  exportAternosChecklistMarkdown,
  exportCurseForgeZipBlob,
  exportDedicatedServerPackageBlob,
  exportManualInstallZipBlob,
  exportModxProjectManifest,
  getHostingProvider,
  inspectPackAssetZip,
  inspectWorldZip,
  isAuthorizedDownloadUrl,
  parseSparkJsonReport,
  splitPackForMultiplayer,
  type Modpack,
  type PackModEntry,
} from '../packages/core/index.ts';

function makeMod(overrides: Partial<PackModEntry> = {}): PackModEntry {
  return {
    projectId: 'p1',
    slug: 'sample-mod',
    title: 'Sample Mod',
    author: 'Tester',
    iconUrl: null,
    projectType: 'mod',
    categories: ['adventure'],
    provider: 'modrinth',
    versionId: 'v1',
    versionNumber: '1.0.0',
    versionType: 'release',
    fileName: 'sample-mod-1.0.0.jar',
    fileSize: 1024 * 1024,
    downloadUrl: 'https://cdn.modrinth.com/data/p1/versions/v1/sample-mod-1.0.0.jar',
    hashes: { sha1: 'abc123', sha512: 'def456' },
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
    id: 'pack-exp',
    name: 'Expansion Test Pack',
    description: 'Testing universal workspace and hosting flows',
    minecraftVersion: '1.21.1',
    loader: 'fabric',
    tags: [],
    archived: false,
    favorite: false,
    createdAt: '2026-12-24T00:00:00.000Z',
    updatedAt: '2026-12-24T00:00:00.000Z',
    hardwareProfile: {
      id: 'mid',
      name: 'Mid-range PC',
      deviceType: 'mid-range-pc',
      systemRamMB: 16384,
      allocatedRamMB: 4096,
      priority: 'balanced',
    },
    mods,
    snapshots: [],
  };
}

describe('Hosting Hub Verified Registry', () => {
  it('stores accurate published specs and explicit MCSRVR non-identification note', () => {
    const falix = getHostingProvider('falix');
    expect(falix.publishedFreeRamMB).toBe(3072);
    expect(falix.maxModpackUploadMB).toBe(100);
    expect(falix.customModpackUpload).toBe('verified');

    const aternos = getHostingProvider('aternos');
    expect(aternos.customModpackUpload).toBe('unsupported');
    expect(aternos.publishedStorageGB).toBe(4);
    expect(aternos.exportStrategy).toBe('catalog-checklist');

    const exaroton = getHostingProvider('exaroton');
    expect(exaroton.officialApi).toBe('verified');
    expect(exaroton.publishedStorageGB).toBe(10);

    const minehut = getHostingProvider('minehut');
    expect(minehut.publishedFreeRamMB).toBe(1024);

    expect(HOSTING_PROVIDERS.some((p) => (p.id as string) === 'mcsrvr')).toBe(false);
    expect(MCSRVR_IDENTIFICATION_NOTE).toContain('MCSRVR');
  });

  it('evaluates hosting compatibility honestly and flags uncertain env mods', () => {
    const pack = makePack([
      makeMod({ projectId: 'm1', slug: 'create', title: 'Create', fileSize: 20 * 1024 * 1024 }),
      makeMod({ projectId: 'm2', slug: 'mystery', title: 'Mystery', clientSide: 'unknown', serverSide: 'unknown' }),
      makeMod({ projectId: 'm3', slug: 'iris', title: 'Iris', projectType: 'shader', serverSide: 'unsupported' }),
    ]);
    const aternosProfile = createDefaultServerProfile('aternos', '1.21.1', 'fabric');
    const report = evaluateHostingCompatibility(pack, aternosProfile);

    expect(report.isEstimate).toBe(true);
    expect(report.uncertainEnvMods).toHaveLength(1);
    expect(report.clientOnlyExcludedCount).toBe(1);
    expect(report.checklistRequired).toBe(true);
    expect(report.findings.some((f) => f.title.includes('Catalog-only'))).toBe(true);
  });
});

describe('Multiplayer Split & Exporters', () => {
  it('excludes shaders/resource packs from server side and tracks uncertainEnvMods', () => {
    const pack = makePack([
      makeMod({ projectId: 'shared', slug: 'fabric-api' }),
      makeMod({ projectId: 'srv', slug: 'spark', clientSide: 'unsupported', serverSide: 'required' }),
      makeMod({ projectId: 'shd', slug: 'complementary', projectType: 'shader', clientSide: 'required', serverSide: 'unsupported' }),
      makeMod({ projectId: 'rp', slug: 'faithful', projectType: 'resourcepack', clientSide: 'required', serverSide: 'required' }),
      makeMod({ projectId: 'unk', slug: 'unknown-mod', clientSide: 'unknown', serverSide: 'unknown' }),
    ]);
    const split = splitPackForMultiplayer(pack, []);
    expect(split.serverOnly.map((m) => m.projectId)).toEqual(['srv']);
    expect(split.clientOnlyOptional.map((m) => m.projectId).sort()).toEqual(['rp', 'shd']);
    expect(split.uncertainEnvMods.map((m) => m.projectId)).toEqual(['unk']);
  });

  it('validates download URL allowlist strictly', () => {
    expect(isAuthorizedDownloadUrl('https://cdn.modrinth.com/data/a/b.jar')).toBe(true);
    expect(isAuthorizedDownloadUrl('http://cdn.modrinth.com/data/a/b.jar')).toBe(false);
    expect(isAuthorizedDownloadUrl('https://evil.example.org/payload.jar')).toBe(false);
    expect(isAuthorizedDownloadUrl('https://user:pass@cdn.modrinth.com/a.jar')).toBe(false);
    expect(isAuthorizedDownloadUrl('javascript:alert(1)')).toBe(false);
  });

  it('exports .modx.json, CurseForge ZIP, Manual Install ZIP, Aternos checklist, and Server ZIP', async () => {
    const pack = makePack([
      makeMod({ projectId: 'a', slug: 'sodium', title: 'Sodium', serverSide: 'unsupported' }),
      makeMod({ projectId: 'b', slug: 'lithium', title: 'Lithium', serverSide: 'required' }),
      makeMod({ projectId: 'bad', slug: 'evil', title: 'Evil', downloadUrl: 'https://evil.test/x.jar' }),
    ]);

    const manifest = exportModxProjectManifest(pack, 'singleplayer');
    const parsed = JSON.parse(manifest.json) as {
      format: string;
      security: { allowShellExecution: boolean; redistribution: boolean };
      files: Array<{ title: string }>;
    };
    expect(parsed.format).toBe('modx-connect-manifest');
    expect(parsed.security.allowShellExecution).toBe(false);
    expect(parsed.security.redistribution).toBe(false);
    expect(parsed.files.map((f) => f.title)).toEqual(['Sodium', 'Lithium']);
    expect(manifest.warnings.some((w) => w.includes('Evil'))).toBe(true);

    const cfZip = await exportCurseForgeZipBlob(pack);
    expect(cfZip.fileName).toContain('curseforge-compat.zip');
    expect(cfZip.uint8.byteLength).toBeGreaterThan(100);

    const manualZip = await exportManualInstallZipBlob(pack);
    expect(manualZip.fileName).toContain('manual-install.zip');

    const serverZip = await exportDedicatedServerPackageBlob(pack, 'Self-Hosted');
    const loadedServer = await JSZip.loadAsync(serverZip.uint8);
    expect(loadedServer.file('SERVER_SETUP_GUIDE.md')).not.toBeNull();
    expect(loadedServer.file('mod-checklist.md')).not.toBeNull();
    expect(loadedServer.file('start-instructions.txt')).not.toBeNull();

    const checklist = exportAternosChecklistMarkdown(pack);
    expect(checklist.markdown).toContain('does **not** support uploading custom');
    expect(checklist.markdown).toContain('Lithium');
  });
});

describe('Safe World & Asset ZIP Inspectors', () => {
  it('inspects valid world ZIP and rejects path traversal', async () => {
    const validZip = new JSZip();
    validZip.file('MyWorld/level.dat', 'stub');
    validZip.file('MyWorld/datapacks/bonus.zip', 'stub');
    const validRes = await inspectWorldZip(await validZip.generateAsync({ type: 'uint8array' }));
    expect(validRes.valid).toBe(true);
    expect(validRes.worldName).toBe('MyWorld');
    expect(validRes.datapackCount).toBe(1);

    const evilZip = new JSZip();
    evilZip.file('../escape.txt', 'bad');
    const evilRes = await inspectWorldZip(await evilZip.generateAsync({ type: 'uint8array' }));
    expect(evilRes.valid).toBe(false);
    expect(evilRes.errors.length).toBeGreaterThan(0);
  });

  it('detects shader pack requiring Iris/Oculus', async () => {
    const zip = new JSZip();
    zip.file('pack.mcmeta', JSON.stringify({ pack: { pack_format: 34, description: 'Shader' } }));
    zip.file('shaders/gbuffers_terrain.fsh', 'void main() {}');
    const res = await inspectPackAssetZip(await zip.generateAsync({ type: 'uint8array' }));
    expect(res.valid).toBe(true);
    expect(res.detectedKind).toBe('shader');
    expect(res.packFormat).toBe(34);
    expect(res.requiredRenderingDep).toContain('Iris');
  });
});

describe('Server Doctor & Spark Parser', () => {
  it('parses real Spark ?raw=1 JSON metadata and rejects malformed input', () => {
    const sparkPayload = JSON.stringify({
      metadata: {
        platformStatistics: {
          tps: { last1m: 15.2, last5m: 16.4, last15m: 17.8 },
          mspt: { last1m: { min: 25.1, median: 54.3, percentile95th: 78.9, max: 112.0 } },
          memory: { heap: { used: 2800 * 1024 * 1024, max: 3072 * 1024 * 1024 } },
          cpu: { processUsage: { last1m: 0.91 } },
          entityCount: 1240,
          gc: { G1: { avgTime: 210 } },
        },
      },
    });
    const parsed = parseSparkJsonReport(sparkPayload);
    expect(parsed.error).toBeUndefined();
    expect(parsed.sample?.tps).toBe(15.2);
    expect(parsed.sample?.msptP95).toBe(78.9);
    expect(parsed.sample?.gcPauseMs).toBe(210);

    const issues = diagnoseServerPerformance(parsed.sample!, "Can't keep up! Running 2800ms behind");
    expect(issues.some((i) => i.id === 'server-tick-overload')).toBe(true);
    expect(issues.some((i) => i.id === 'gc-memory-pressure')).toBe(true);
    expect(issues.some((i) => i.id === 'log-cant-keep-up')).toBe(true);
    expect(issues.some((i) => i.id === 'high-entity-count')).toBe(true);

    const bad = parseSparkJsonReport('{not-json');
    expect(bad.sample).toBeNull();
    expect(bad.error).toBeTruthy();
  });

  it('distinguishes client FPS bottleneck and network ping from healthy server TPS', () => {
    const fpsIssues = diagnoseServerPerformance({
      source: 'manual',
      recordedAt: '2026-12-24T00:00:00.000Z',
      tps: 20,
      clientFps: 19,
      pingMs: 240,
    });
    expect(fpsIssues.some((i) => i.id === 'client-fps-bottleneck')).toBe(true);
    expect(fpsIssues.some((i) => i.id === 'network-latency')).toBe(true);
    expect(fpsIssues.some((i) => i.id === 'server-tick-overload')).toBe(false);
  });
});
