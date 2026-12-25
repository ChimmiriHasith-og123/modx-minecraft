import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  LAUNCHER_CAPABILITIES,
  buildManualInstallGuide,
  buildModrinthIndex,
  buildModxConnectDeepLink,
  computeConnectUpdateDiff,
  decodeMultiplayerJoinCode,
  encodeMultiplayerJoinCode,
  exportDedicatedServerPackageBlob,
  exportManualInstallZipBlob,
  getRequiredJavaMajorVersion,
  parseAndValidateDeepLink,
  sanitizeServerAddress,
  type Modpack,
  type PackModEntry,
} from '../packages/core/index.ts';

function makeMod(overrides: Partial<PackModEntry>): PackModEntry {
  return {
    projectId: 'p1',
    slug: 'sodium',
    title: 'Sodium',
    author: 'jellysquid3',
    iconUrl: null,
    projectType: 'mod',
    categories: ['optimization'],
    provider: 'modrinth',
    versionId: 'v1',
    versionNumber: '0.6.0',
    versionType: 'release',
    fileName: 'sodium-0.6.0.jar',
    fileSize: 1024,
    downloadUrl: 'https://cdn.modrinth.com/data/AANobbMI/versions/1/sodium.jar',
    hashes: {},
    clientSide: 'required',
    serverSide: 'unsupported',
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

describe('MODX Connect deep-link protocol', () => {
  it('round-trips a valid multiplayer deep link safely', () => {
    const uri = buildModxConnectDeepLink({
      action: 'play-friends',
      projectId: 'pack-42',
      name: 'Emerald SMP',
      minecraftVersion: '1.21.1',
      loader: 'fabric',
      loaderVersion: '0.16.10',
      serverAddress: 'play.example.net:25565',
      manifestUrl: 'https://cdn.modrinth.com/data/test/manifest.json',
    });
    const parsed = parseAndValidateDeepLink(uri);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.action).toBe('play-friends');
      expect(parsed.data.projectId).toBe('pack-42');
      expect(parsed.data.serverAddress).toBe('play.example.net:25565');
    }
  });

  it('rejects unsafe schemes, actions, credentials, and untrusted manifest URLs', () => {
    expect(parseAndValidateDeepLink('javascript:alert(1)').ok).toBe(false);
    expect(parseAndValidateDeepLink('modx://connect/exec?id=a&mc=1.21.1&loader=fabric').ok).toBe(false);
    expect(parseAndValidateDeepLink('modx://user:pass@connect/install?id=a&mc=1.21.1&loader=fabric').ok).toBe(false);
    expect(
      parseAndValidateDeepLink(
        'modx://connect/install?id=a&mc=1.21.1&loader=fabric&manifest=https://evil.example/a.json'
      ).ok
    ).toBe(false);
    expect(sanitizeServerAddress('https://play.example.com')).toBeUndefined();
    expect(sanitizeServerAddress('play.example.com;whoami')).toBeUndefined();
    expect(sanitizeServerAddress('[2001:db8::1]:25565')).toBe('[2001:db8::1]:25565');
  });
});

describe('Multiplayer join codes', () => {
  it('encodes and decodes credential-free join codes', () => {
    const code = encodeMultiplayerJoinCode({
      packName: 'Cozy Builders',
      projectId: 'cozy-1',
      minecraftVersion: '1.21.1',
      loader: 'fabric',
      serverAddress: 'smp.example.org',
      modCount: 18,
    });
    expect(code.startsWith('MODX1-')).toBe(true);
    const decoded = decodeMultiplayerJoinCode(code);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.payload.packName).toBe('Cozy Builders');
      expect(decoded.payload.serverAddress).toBe('smp.example.org');
      expect(decoded.payload.modCount).toBe(18);
    }
    expect(decodeMultiplayerJoinCode('INVALID-abc').ok).toBe(false);
  });
});

describe('Launcher capabilities & Java requirement helper', () => {
  it('exposes honest launcher capability entries including SKlauncher and Android launchers', () => {
    const prism = LAUNCHER_CAPABILITIES.find((c) => c.id === 'prism');
    const sk = LAUNCHER_CAPABILITIES.find((c) => c.id === 'sklauncher');
    const official = LAUNCHER_CAPABILITIES.find((c) => c.id === 'minecraft-official');
    const pojav = LAUNCHER_CAPABILITIES.find((c) => c.id === 'pojavlauncher');
    const mj = LAUNCHER_CAPABILITIES.find((c) => c.id === 'mj-launcher');
    expect(prism?.supportLevel).toBe('primary');
    expect(prism?.directLaunchCli).toBe(true);
    expect(sk?.platform).toBe('windows');
    expect(sk?.supportLevel).toBe('supported');
    expect(sk?.directLaunchCli).toBe(false);
    expect(sk?.instanceCreation).toBe('supported');
    expect(official?.supportLevel).toBe('manual-only');
    expect(official?.directLaunchCli).toBe(false);
    expect(pojav?.platform).toBe('android');
    expect(pojav?.automatedInstall).toBe('experimental');
    expect(mj?.platform).toBe('android');
    expect(mj?.mrpackImport).toBe(true);
    expect(mj?.automatedLaunch).toBe('experimental');
  });

  it('supports open-instance deep-link action safely', () => {
    const uri = buildModxConnectDeepLink({
      action: 'open-instance',
      projectId: 'pack-99',
      name: 'Skyblock',
      minecraftVersion: '1.21.1',
      loader: 'fabric',
    });
    const parsed = parseAndValidateDeepLink(uri);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.action).toBe('open-instance');
      expect(parsed.data.projectId).toBe('pack-99');
    }
  });

  it('builds tailored Windows SKlauncher and Android PojavLauncher manual guides', () => {
    const pack = {
      name: 'Lean Adventure',
      minecraftVersion: '1.21.1',
      loader: 'fabric' as const,
      mods: [makeMod({ projectType: 'mod' }), makeMod({ projectId: 'r1', projectType: 'resourcepack', slug: 'rp' })],
    };
    const winGuide = buildManualInstallGuide(pack, {
      platform: 'windows',
      launcherId: 'sklauncher',
      target: 'client',
      instanceMode: 'new',
    });
    expect(winGuide.requiredJavaMajor).toBe(21);
    expect(winGuide.steps.some((s) => s.includes('SKlauncher'))).toBe(true);
    expect(winGuide.folderTree.some((line) => line.includes('resourcepacks/'))).toBe(true);

    const androidGuide = buildManualInstallGuide(pack, {
      platform: 'android',
      launcherId: 'pojavlauncher',
      target: 'client',
      instanceMode: 'new',
    });
    expect(androidGuide.platform).toBe('android');
    expect(androidGuide.basePathHint.toLowerCase()).toContain('scoped storage');
  });

  it('determines recommended Java major version across MC releases', () => {
    expect(getRequiredJavaMajorVersion('1.21.4')).toBe(21);
    expect(getRequiredJavaMajorVersion('1.20.5')).toBe(21);
    expect(getRequiredJavaMajorVersion('1.20.1')).toBe(17);
    expect(getRequiredJavaMajorVersion('1.19.2')).toBe(17);
    expect(getRequiredJavaMajorVersion('1.17.1')).toBe(16);
    expect(getRequiredJavaMajorVersion('1.12.2')).toBe(8);
  });
});

describe('Connect update diff engine', () => {
  it('computes adds, updates, removals, and preserves worlds', () => {
    const installed = [
      makeMod({ projectId: 'a', versionId: 'v1' }),
      makeMod({ projectId: 'b', versionId: 'v1' }),
      makeMod({ projectId: 'c', versionId: 'v1' }),
    ];
    const target = [
      makeMod({ projectId: 'a', versionId: 'v1' }),
      makeMod({ projectId: 'b', versionId: 'v2' }),
      makeMod({ projectId: 'd', versionId: 'v1' }),
    ];
    const diff = computeConnectUpdateDiff(installed, target);
    expect(diff.unchanged.map((m) => m.projectId)).toEqual(['a']);
    expect(diff.toUpdate.map((u) => u.to.projectId)).toEqual(['b']);
    expect(diff.toAdd.map((m) => m.projectId)).toEqual(['d']);
    expect(diff.toRemove.map((m) => m.projectId)).toEqual(['c']);
    expect(diff.worldsPreserved).toBe(true);
  });
});

describe('Export correctness and README-FIRST.md', () => {
  const basePack: Modpack = {
    id: 'test-pack',
    name: 'Test Stabilization Pack',
    description: 'Verification pack',
    minecraftVersion: '1.21.1',
    loader: 'fabric',
    createdAt: '2026-12-25T00:00:00.000Z',
    updatedAt: '2026-12-25T00:00:00.000Z',
    hardwareProfile: {
      id: 'mid',
      name: 'Mid PC',
      deviceType: 'mid-range-pc',
      systemRamMB: 16384,
      allocatedRamMB: 4096,
      priority: 'balanced',
    },
    mods: [],
    snapshots: [],
    tags: [],
    archived: false,
    favorite: false,
    validationStatus: 'unresolved',
  };

  it('warns clearly on empty modpacks while still producing a valid index', () => {
    const res = buildModrinthIndex(basePack, 'full');
    expect(res.valid).toBe(true);
    expect(res.warnings.some((w) => w.includes('0 enabled mods'))).toBe(true);
  });

  it('includes README-FIRST.md in Manual Install and Server Package ZIPs', async () => {
    const manual = await exportManualInstallZipBlob(basePack);
    expect(manual.exportKind).toBe('documentation-only');
    const manualZip = await JSZip.loadAsync(manual.uint8);
    expect(Object.keys(manualZip.files)).toContain('README-FIRST.md');
    expect(Object.keys(manualZip.files)).toContain('INSTALL_GUIDE.md');

    const withMod: Modpack = { ...basePack, mods: [makeMod({ serverSide: 'required' })] };
    const server = await exportDedicatedServerPackageBlob(withMod, 'Self-Hosted');
    const serverZip = await JSZip.loadAsync(server.uint8);
    expect(Object.keys(serverZip.files)).toContain('README-FIRST.md');
    expect(Object.keys(serverZip.files)).toContain('SERVER_SETUP_GUIDE.md');
    expect(Object.keys(serverZip.files)).toContain('mod-checklist.md');
  });
});
