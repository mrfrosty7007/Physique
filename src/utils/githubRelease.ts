const RELEASE_DOWNLOAD_PREFIX = 'https://github.com/mrfrosty7007/Physique/releases/download/';

export interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

export function isNewerReleaseVersion(latest: string, current: string): boolean {
  const parse = (version: string): number[] | null => {
    const normalized = version.trim().replace(/^v/i, '');
    if (!/^\d+(\.\d+){0,2}$/.test(normalized)) return null;
    return normalized.split('.').map(Number);
  };
  const latestParts = parse(latest);
  const currentParts = parse(current);
  if (!latestParts || !currentParts) return false;
  for (let i = 0; i < 3; i += 1) {
    const delta = (latestParts[i] ?? 0) - (currentParts[i] ?? 0);
    if (delta !== 0) return delta > 0;
  }
  return false;
}

export function findTrustedApkUrl(assets: GitHubReleaseAsset[]): string | null {
  const asset = assets.find((item) => item.name === 'Physique.apk');
  if (!asset?.browser_download_url) return null;
  try {
    const url = new URL(asset.browser_download_url);
    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'github.com' ||
      !url.href.startsWith(RELEASE_DOWNLOAD_PREFIX) ||
      !url.pathname.endsWith('/Physique.apk')
    ) return null;
    return url.href;
  } catch {
    return null;
  }
}
