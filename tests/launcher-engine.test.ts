import { describe, expect, it } from 'vitest';
import {
  LAUNCHER_ADAPTERS,
  evaluateMobileCompatibility,
  getAdaptersForPlatform,
  getLauncherAdapter,
  isValidAndroidPackageName,
  selectRecommendedLauncherId,
  type LauncherPackRef,
} from '../packages/core/index.ts';

const samplePack: LauncherPackRef = {
  id: 'pack-smp',
  name: 'OG Survival Plus',
  minecraftVersion: '1.21.1',
  loader: 'fabric',
  loaderVersion: '0.16.9',
  serverAddress: 'play.example.net:25565',
};

describe('Universal Launcher Integration Engine', () => {
  it('REGRESSION: selects SKlauncher when SKlauncher is detected and Prism is missing (even if pref says prism)', () => {
    const detected = [
      { id: 'sklauncher', detected: true, platform: 'windows' as const },
      { id: 'prism', detected: false, platform: 'cross-platform' as const },
      { id: 'modrinth-app', detected: false, platform: 'cross-platform' as const },
    ];
    expect(selectRecommendedLauncherId(detected, 'prism', 'windows')).toBe('sklauncher');
    expect(selectRecommendedLauncherId(detected, '', 'windows')).toBe('sklauncher');
    expect(selectRecommendedLauncherId(detected, undefined, 'windows')).toBe('sklauncher');
  });

  it('respects user preferred launcher when it IS detected on the platform', () => {
    const detected = [
      { id: 'sklauncher', detected: true, platform: 'windows' as const },
      { id: 'prism', detected: true, platform: 'cross-platform' as const },
    ];
    expect(selectRecommendedLauncherId(detected, 'prism', 'windows')).toBe('prism');
    expect(selectRecommendedLauncherId(detected, 'sklauncher', 'windows')).toBe('sklauncher');
  });

  it('selects Android launchers strictly on Android', () => {
    const detected = [
      { id: 'sklauncher', detected: true, platform: 'windows' as const },
      { id: 'pojavlauncher', detected: false, platform: 'android' as const },
      { id: 'mj-launcher', detected: true, platform: 'android' as const },
    ];
    expect(selectRecommendedLauncherId(detected, 'pojavlauncher', 'android')).toBe('mj-launcher');
    expect(selectRecommendedLauncherId(detected, 'prism', 'android')).toBe('mj-launcher');
    expect(getAdaptersForPlatform('android').map((a) => a.id).sort()).toEqual([
      'mj-launcher',
      'pojavlauncher',
    ]);
  });

  it('registers independent adapters for every documented Windows & Android launcher', () => {
    const ids = LAUNCHER_ADAPTERS.map((a) => a.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'sklauncher',
        'prism',
        'modrinth-app',
        'curseforge',
        'atlauncher',
        'minecraft-official',
        'pojavlauncher',
        'mj-launcher',
      ])
    );

    for (const adapter of LAUNCHER_ADAPTERS) {
      const plan = adapter.planPlayAction(samplePack, {
        detected: true,
        instanceDir: `/tmp/${adapter.id}/pack`,
      });
      expect(plan.selectedLauncherId).toBe(adapter.id);
      expect(plan.launchConfirmed).toBe(false);
      expect(plan.requiredJavaMajor).toBe(21);

      const relink = adapter.planRelink('prism', `/tmp/existing`, samplePack);
      expect(relink.redownloadsMods).toBe(false);
      expect(relink.preservesWorlds).toBe(true);
      expect(relink.toLauncherId).toBe(adapter.id);

      const mp = adapter.planMultiplayerHandoff(samplePack, 'play.example.net:25565');
      expect(mp.serverAddress).toBe('play.example.net:25565');
      expect(mp.steps.length).toBeGreaterThan(0);
    }
  });

  it('builds safe SKlauncher launcher_profiles.json artifact requiring launcher closed', () => {
    const sk = getLauncherAdapter('sklauncher');
    expect(sk).toBeDefined();
    const cfg = sk!.buildProfileConfig(samplePack, {
      instanceDir: 'C:\\MODX-Instances\\OG-Survival-Plus\\.minecraft',
      maxMemoryMB: 4096,
    });
    expect(cfg.format).toBe('launcher-profiles-json');
    expect(cfg.requiresLauncherClosed).toBe(true);
    const parsed = JSON.parse(cfg.content) as Record<string, Record<string, string>>;
    const entry = Object.values(parsed)[0];
    expect(entry.lastVersionId).toBe('fabric-loader-0.16.9-1.21.1');
    expect(entry.gameDir).toBe('C:\\MODX-Instances\\OG-Survival-Plus\\.minecraft');
    expect(entry.javaArgs).toContain('-Xmx4096M');
  });

  it('validates real PojavLauncher and MJ Launcher Android package names', () => {
    expect(getLauncherAdapter('pojavlauncher')?.androidPackageName).toBe('net.kdt.pojavlaunch');
    expect(getLauncherAdapter('mj-launcher')?.androidPackageName).toBe('git.artdeell.mjlaunch');
    expect(getLauncherAdapter('mj-launcher')?.androidFileImport).toContain('mrpack');
    expect(isValidAndroidPackageName('net.kdt.pojavlaunch')).toBe(true);
    expect(isValidAndroidPackageName('git.artdeell.mjlaunch')).toBe(true);
    expect(isValidAndroidPackageName('bad pkg;rm -rf')).toBe(false);
    expect(isValidAndroidPackageName('nodot')).toBe(false);
  });

  it('honestly reports missing launcher instead of falling back to Prism', () => {
    const sk = getLauncherAdapter('sklauncher')!;
    const plan = sk.planPlayAction(samplePack, {
      detected: false,
      executablePath: null,
      instanceDir: 'C:\\MODX-Instances\\pack',
    });
    expect(plan.outcome).toBe('missing-launcher');
    expect(plan.selectedLauncherId).toBe('sklauncher');
    expect(plan.launchConfirmed).toBe(false);
  });

  it('produces Android mobile RAM and shader compatibility warnings', () => {
    const report = evaluateMobileCompatibility(
      {
        minecraftVersion: '1.21.1',
        loader: 'forge',
        mods: [
          {
            projectId: 's1',
            provider: 'modrinth',
            slug: 'bsl',
            title: 'BSL Shaders',
            author: 'capttatsu',
            iconUrl: null,
            projectType: 'shader',
            categories: ['shaders'],
            versionId: 'v1',
            versionNumber: '1.0',
            versionType: 'release',
            fileName: 'bsl.zip',
            fileSize: 1000,
            downloadUrl: 'https://cdn.modrinth.com/data/bsl/bsl.zip',
            hashes: {},
            clientSide: 'required',
            serverSide: 'unsupported',
            dependencies: [],
            enabled: true,
            pinned: false,
            installedAs: 'user',
            requiredBy: [],
            compatibilityStatus: 'metadata-compatible',
            gameVersions: ['1.21.1'],
            loaders: ['fabric'],
          },
        ],
      },
      4
    );
    expect(report.riskLevel).toBe('high');
    expect(report.recommendedRamMB).toBeLessThanOrEqual(2048);
    expect(report.warnings.length).toBeGreaterThanOrEqual(2);
  });
});
