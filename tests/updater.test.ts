import { describe, expect, it } from 'vitest';
import {
  checkForAppUpdates,
  compareSemver,
  isSafeGitHubReleaseUrl,
  isValidGitHubRepoSlug,
  parseGitHubReleasePayload,
} from '../packages/core/updater.ts';

describe('MODX safe GitHub Releases update checker', () => {
  it('validates owner/repo slugs strictly', () => {
    expect(isValidGitHubRepoSlug('CreativeOG123/MODX')).toBe(true);
    expect(isValidGitHubRepoSlug('modx-team/app_v2.0')).toBe(true);
    expect(isValidGitHubRepoSlug('')).toBe(false);
    expect(isValidGitHubRepoSlug('only-owner')).toBe(false);
    expect(isValidGitHubRepoSlug('owner/repo/extra')).toBe(false);
    expect(isValidGitHubRepoSlug('owner/repo.')).toBe(false);
    expect(isValidGitHubRepoSlug('../evil/repo')).toBe(false);
  });

  it('allows only HTTPS GitHub release and asset hosts', () => {
    expect(
      isSafeGitHubReleaseUrl('https://github.com/CreativeOG123/MODX/releases/tag/v0.2.0')
    ).toBe(true);
    expect(
      isSafeGitHubReleaseUrl('https://objects.githubusercontent.com/github-production-release-asset/123')
    ).toBe(true);
    expect(isSafeGitHubReleaseUrl('http://github.com/CreativeOG123/MODX/releases')).toBe(false);
    expect(isSafeGitHubReleaseUrl('https://evil.example/MODX.msi')).toBe(false);
    expect(isSafeGitHubReleaseUrl('https://user:pass@github.com/a/b')).toBe(false);
  });

  it('compares semantic versions accurately', () => {
    expect(compareSemver('v0.2.0', '0.1.0')).toBeGreaterThan(0);
    expect(compareSemver('0.1.0', 'v0.1.0')).toBe(0);
    expect(compareSemver('0.1.0', '0.1.1')).toBeLessThan(0);
    expect(compareSemver('1.0.0-alpha.1', '0.9.9')).toBeGreaterThan(0);
  });

  it('parses release payloads and filters untrusted asset URLs', () => {
    const result = parseGitHubReleasePayload(
      {
        tag_name: 'v0.2.0',
        html_url: 'https://github.com/CreativeOG123/MODX/releases/tag/v0.2.0',
        body: 'Bug fixes and launcher improvements.',
        assets: [
          {
            name: 'MODX-Connect_0.2.0_x64.msi',
            size: 12_000_000,
            browser_download_url:
              'https://github.com/CreativeOG123/MODX/releases/download/v0.2.0/MODX-Connect_0.2.0_x64.msi',
          },
          {
            name: 'modx-connect-arm64.apk',
            size: 18_500_000,
            browser_download_url:
              'https://objects.githubusercontent.com/release/modx-connect-arm64.apk',
          },
          {
            name: 'malicious.exe',
            size: 999,
            browser_download_url: 'https://untrusted.example/malicious.exe',
          },
        ],
      },
      '0.1.0'
    );

    expect(result.status).toBe('update-available');
    expect(result.latestVersion).toBe('v0.2.0');
    expect(result.autoInstallEnabled).toBe(false);
    expect(result.preservesUserData).toBe(true);
    expect(result.assets).toHaveLength(2);
    expect(result.assets[0].platform).toBe('windows');
    expect(result.assets[1].platform).toBe('android');
  });

  it('reports up-to-date and handles invalid repo or HTTP errors cleanly', async () => {
    const unconfigured = await checkForAppUpdates('invalid', '0.1.0');
    expect(unconfigured.status).toBe('not-configured');

    const okFetch = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: 'v0.1.0',
        html_url: 'https://github.com/CreativeOG123/MODX/releases/tag/v0.1.0',
        assets: [],
      }),
    })) as unknown as typeof fetch;

    const upToDate = await checkForAppUpdates('CreativeOG123/MODX', '0.1.0', okFetch);
    expect(upToDate.status).toBe('up-to-date');

    const missingFetch = (async () => ({
      ok: false,
      status: 404,
    })) as unknown as typeof fetch;

    const missing = await checkForAppUpdates('CreativeOG123/MODX', '0.1.0', missingFetch);
    expect(missing.status).toBe('error');
  });
});
