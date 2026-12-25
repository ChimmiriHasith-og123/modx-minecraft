import { describe, expect, it } from 'vitest';
import {
  LAUNCHER_CAPABILITIES,
  buildModxConnectDeepLink,
  computeConnectUpdateDiff,
  decodeMultiplayerJoinCode,
  encodeMultiplayerJoinCode,
  getRequiredJavaMajorVersion,
  parseAndValidateDeepLink,
  sanitizeServerAddress,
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
  it('exposes honest launcher capability entries', () => {
    const prism = LAUNCHER_CAPABILITIES.find((c) => c.id === 'prism');
    const official = LAUNCHER_CAPABILITIES.find((c) => c.id === 'minecraft-official');
    expect(prism?.supportLevel).toBe('primary');
    expect(prism?.directLaunchCli).toBe(true);
    expect(official?.supportLevel).toBe('guided');
    expect(official?.directLaunchCli).toBe(false);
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
