import { useCallback, useEffect, useState } from 'react';
import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { findTrustedApkUrl, isNewerReleaseVersion } from '../utils/githubRelease';

const RELEASE_API = 'https://api.github.com/repos/mrfrosty7007/Physique/releases/latest';

interface UpdateInstallerPlugin {
  downloadAndInstall(options: { url: string }): Promise<{ downloadId: number }>;
  addListener(
    eventName: 'updateDownloadComplete' | 'updateDownloadFailed',
    listenerFunc: (event: { message?: string }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const UpdateInstaller = registerPlugin<UpdateInstallerPlugin>('UpdateInstaller');

type UpdateStatus = 'unsupported' | 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'error';

interface UpdateInfo {
  status: UpdateStatus;
  currentVersion: string;
  latestVersion: string | null;
  releaseNotes: string | null;
  downloadUrl: string | null;
  message: string | null;
}

export function useAppUpdate() {
  const [info, setInfo] = useState<UpdateInfo>({
    status: Capacitor.isNativePlatform() ? 'idle' : 'unsupported',
    currentVersion: '—',
    latestVersion: null,
    releaseNotes: null,
    downloadUrl: null,
    message: null,
  });

  const checkForUpdates = useCallback(async () => {
    if (!Capacitor.isNativePlatform()) return;
    setInfo((current) => ({ ...current, status: 'checking', message: null }));
    try {
      const appInfo = await App.getInfo();
      const response = await fetch(RELEASE_API, {
        cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (response.status === 404) {
        setInfo({
          status: 'error', currentVersion: appInfo.version, latestVersion: null,
          releaseNotes: null, downloadUrl: null,
          message: 'No GitHub release has been published yet.',
        });
        return;
      }
      if (!response.ok) throw new Error(`GitHub release check failed (${response.status}).`);
      const release = await response.json() as {
        tag_name?: string;
        body?: string;
        assets?: Array<{ name?: string; browser_download_url?: string }>;
      };
      const latestVersion = release.tag_name?.replace(/^v/i, '') ?? '';
      const downloadUrl = findTrustedApkUrl(release.assets ?? []);
      if (!latestVersion || !downloadUrl) {
        throw new Error('The latest GitHub release is missing its signed Physique.apk asset.');
      }
      const available = isNewerReleaseVersion(latestVersion, appInfo.version);
      setInfo({
        status: available ? 'available' : 'current',
        currentVersion: appInfo.version,
        latestVersion,
        releaseNotes: release.body?.trim() || null,
        downloadUrl,
        message: available ? null : 'You have the latest version installed.',
      });
    } catch (error) {
      setInfo((current) => ({
        ...current,
        status: 'error',
        message: error instanceof Error ? error.message : 'Could not check for app updates.',
      }));
    }
  }, []);

  const downloadAndInstall = useCallback(async () => {
    if (!info.downloadUrl) return;
    setInfo((current) => ({ ...current, status: 'downloading', message: 'Starting secure APK download…' }));
    try {
      await UpdateInstaller.downloadAndInstall({ url: info.downloadUrl });
      setInfo((current) => ({
        ...current,
        message: 'Download started. Android will ask you to approve the installation when it finishes.',
      }));
    } catch (error) {
      setInfo((current) => ({
        ...current,
        status: 'error',
        message: error instanceof Error ? error.message : 'Could not start the update download.',
      }));
    }
  }, [info.downloadUrl]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void checkForUpdates();
    let mounted = true;
    let complete: { remove: () => Promise<void> } | null = null;
    let failed: { remove: () => Promise<void> } | null = null;
    void UpdateInstaller.addListener('updateDownloadComplete', () => {
      setInfo((current) => ({ ...current, status: 'available', message: 'APK downloaded. Review and approve the Android installation prompt.' }));
    }).then((listener) => {
      if (mounted) complete = listener;
      else void listener.remove();
    });
    void UpdateInstaller.addListener('updateDownloadFailed', (event) => {
      setInfo((current) => ({ ...current, status: 'error', message: event.message || 'APK download failed.' }));
    }).then((listener) => {
      if (mounted) failed = listener;
      else void listener.remove();
    });
    return () => {
      mounted = false;
      void complete?.remove();
      void failed?.remove();
    };
  }, [checkForUpdates]);

  return { ...info, checkForUpdates, downloadAndInstall };
}
