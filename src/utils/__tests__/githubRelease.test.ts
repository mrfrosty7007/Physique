import { describe, expect, it } from 'vitest';
import { findTrustedApkUrl, isNewerReleaseVersion } from '../githubRelease';

describe('GitHub release update parsing', () => {
  it('compares stable numeric versions correctly', () => {
    expect(isNewerReleaseVersion('v1.2.0', '1.1.9')).toBe(true);
    expect(isNewerReleaseVersion('1.0.0', 'v1.0')).toBe(false);
    expect(isNewerReleaseVersion('not-a-version', '1.0.0')).toBe(false);
  });

  it('accepts only the named APK asset from the configured GitHub release path', () => {
    const good = 'https://github.com/mrfrosty7007/Physique/releases/download/v1.2.0/Physique.apk';
    expect(findTrustedApkUrl([{ name: 'Physique.apk', browser_download_url: good }])).toBe(good);
    expect(findTrustedApkUrl([{ name: 'Physique.apk', browser_download_url: 'https://evil.example/Physique.apk' }])).toBeNull();
    expect(findTrustedApkUrl([{ name: 'other.apk', browser_download_url: good }])).toBeNull();
  });
});
