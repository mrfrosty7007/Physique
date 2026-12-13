import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Loader2,
  Shield,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { PhysiqueRepository } from '../services/repository';
import {
  PHOTO_CATEGORIES,
  type AccountInfo,
  type PhotoCategory,
  type ProgressPhoto,
  type UserSettings,
} from '../types/physique';
import { formatCalendarDate, formatFileSize } from '../utils/date';
import { exportAllPhotosArchive, type ExportProgress } from '../utils/exportArchive';
import { CategoryBadge } from './CategoryBadge';
import { ConfirmDialog } from './ConfirmDialog';
import { PhotoThumbnail } from './PhotoThumbnail';
import { AppUpdateCard } from './AppUpdateCard';

interface SettingsViewProps {
  photos: ProgressPhoto[];
  settings: UserSettings;
  accountInfo: AccountInfo;
  repository: PhysiqueRepository;
  isStandalone?: boolean;
  isInstallable?: boolean;
  onPromptInstall?: () => Promise<void> | void;
  onUpdateSettings: (next: UserSettings) => Promise<void>;
  onDeletePhoto: (id: string) => Promise<void>;
  onDeleteAllData: () => Promise<void>;
}

export function SettingsView({
  photos,
  settings,
  accountInfo,
  repository,
  isStandalone = false,
  isInstallable = false,
  onPromptInstall,
  onUpdateSettings,
  onDeletePhoto,
  onDeleteAllData,
}: SettingsViewProps) {
  const [savingCategory, setSavingCategory] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [photoToDelete, setPhotoToDelete] = useState<ProgressPhoto | null>(null);
  const [isDeletingPhoto, setIsDeletingPhoto] = useState(false);
  const [deletePhotoError, setDeletePhotoError] = useState<string | null>(null);
  const [showDeleteAllConfirm, setShowDeleteAllConfirm] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [deleteAllError, setDeleteAllError] = useState<string | null>(null);

  const totalStorageBytes = useMemo(
    () => photos.reduce((acc, p) => acc + p.fileSize, 0),
    [photos]
  );

  const handleCategoryChange = async (category: PhotoCategory) => {
    if (category === settings.defaultCategory) return;
    setSavingCategory(true);
    setSavedNotice(false);
    setSettingsError(null);
    try {
      await onUpdateSettings({ defaultCategory: category });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } catch (error) {
      setSettingsError(
        error instanceof Error ? error.message : 'Failed to save category preference.'
      );
    } finally {
      setSavingCategory(false);
    }
  };

  const handleExportAll = async () => {
    setExportError(null);
    setExportMessage(null);
    setIsExporting(true);
    try {
      const result = await exportAllPhotosArchive(photos, repository, (progress) => {
        setExportProgress(progress);
      });
      setExportMessage(
        `Exported ${result.count} original ${result.count === 1 ? 'photo' : 'photos'} to ${result.filename}.`
      );
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : 'Failed to export archive.'
      );
    } finally {
      setIsExporting(false);
      setExportProgress(null);
    }
  };

  const handleConfirmDeleteSingle = async () => {
    if (!photoToDelete) return;
    setDeletePhotoError(null);
    setIsDeletingPhoto(true);
    try {
      await onDeletePhoto(photoToDelete.id);
      setPhotoToDelete(null);
    } catch (error) {
      setDeletePhotoError(
        error instanceof Error ? error.message : 'Failed to delete photo.'
      );
    } finally {
      setIsDeletingPhoto(false);
    }
  };

  const handleConfirmDeleteAll = async () => {
    setDeleteAllError(null);
    setIsDeletingAll(true);
    try {
      await onDeleteAllData();
      setShowDeleteAllConfirm(false);
    } catch (error) {
      setDeleteAllError(
        error instanceof Error ? error.message : 'Failed to erase data.'
      );
    } finally {
      setIsDeletingAll(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">Settings</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Preferences, app installation, full-quality export, and privacy controls.
        </p>
      </div>

      {/* PWA App Installation */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#09090B] text-[#22E58A]">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                Mobile App (PWA)
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                {isStandalone
                  ? 'Running in standalone app mode without browser navigation bars.'
                  : 'Install Physique to your Android home screen for full-screen gym check-ins.'}
              </p>
            </div>
          </div>

          {isStandalone ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-[#22E58A]/30 bg-[#22E58A]/10 px-3 py-2 text-xs font-medium text-[#22E58A] sm:self-auto">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Installed Mode
            </span>
          ) : isInstallable && onPromptInstall ? (
            <button
              type="button"
              onClick={() => void onPromptInstall()}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#22E58A] px-4 py-2 text-xs font-semibold text-[#04130B] transition active:scale-95 hover:bg-[#1cd47d]"
            >
              <Download className="h-3.5 w-3.5" />
              Install App
            </button>
          ) : (
            <span className="text-[11px] text-zinc-500">
              Android Chrome: tap ⋮ → Install app
            </span>
          )}
        </div>
      </section>

      <AppUpdateCard />

      {/* Default Photo Category */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              Default Photo Category
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Pre-selected category whenever you queue new photos for upload.
            </p>
          </div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#22E58A]/30 bg-[#22E58A]/10 px-2.5 py-1 text-xs font-medium text-[#22E58A]">
              <Check className="h-3.5 w-3.5" />
              Saved
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PHOTO_CATEGORIES.map((category) => {
            const active = settings.defaultCategory === category;
            return (
              <button
                key={category}
                type="button"
                disabled={savingCategory}
                onClick={() => void handleCategoryChange(category)}
                className={`rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'border-[#22E58A]/50 bg-[#22E58A]/15 text-[#22E58A]'
                    : 'border-white/[0.08] bg-[#09090B] text-zinc-300 hover:border-white/[0.18] hover:text-white'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
        {settingsError && (
          <p className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {settingsError}
          </p>
        )}
      </section>

      {/* Local Vault & Storage Info */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-4 w-4 text-[#22E58A]" />
            <h2 className="text-base font-semibold text-white">
              Local Vault & Storage
            </h2>
          </div>

          {accountInfo.isPersistentStorageGranted === true && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#22E58A]/30 bg-[#22E58A]/10 px-2.5 py-1 text-[11px] font-medium text-[#22E58A]">
              <Shield className="h-3 w-3" />
              Persistent storage active
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/[0.06] bg-[#09090B] p-3.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Storage Engine
            </span>
            <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-white">
              <Shield className="h-3.5 w-3.5 text-[#22E58A]" />
              {accountInfo.storageLabel}
            </p>
            <p className="mt-0.5 truncate text-xs text-zinc-500">
              Offline-ready on this device
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-[#09090B] p-3.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Stored Photos
            </span>
            <p className="mt-1.5 text-sm font-semibold tabular-nums text-white">
              {photos.length} original {photos.length === 1 ? 'file' : 'files'}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              Zero compression applied
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-[#09090B] p-3.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Storage Footprint
            </span>
            <p className="mt-1.5 text-sm font-semibold tabular-nums text-white">
              {formatFileSize(totalStorageBytes)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              {accountInfo.quotaBytes
                ? `${formatFileSize(accountInfo.quotaBytes)} browser quota`
                : 'Stored privately on device'}
            </p>
          </div>
        </div>

        {accountInfo.isPersistentStorageGranted !== true && (
          <div className="mt-4 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3.5 text-xs leading-relaxed text-amber-100">
            {accountInfo.isPersistentStorageGranted === false
              ? 'Your browser did not grant protection from automatic storage eviction. Export ZIP backups regularly to protect your on-device photos.'
              : 'This browser cannot confirm protection from automatic storage eviction. Export ZIP backups regularly to protect your on-device photos.'}
          </div>
        )}

        <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#09090B] p-4">
          <div className="flex items-start gap-2.5">
            <Database className="mt-0.5 h-4 w-4 shrink-0 text-[#22E58A]" />
            <div className="text-xs leading-relaxed text-zinc-400">
              <p className="font-medium text-zinc-200">
                100% Local & Private Storage
              </p>
              <p className="mt-1">
                All progress photos, EXIF dates, and notes are stored strictly inside this device&apos;s IndexedDB database with zero cloud servers or external uploads. Export a ZIP archive below before clearing browser site data or switching devices.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Export All Progress Photos */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-white">
              Export All Progress Photos
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Download a ZIP archive containing every original uncompressed photo plus a JSON metadata manifest.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleExportAll()}
            disabled={isExporting || photos.length === 0}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-[#09090B] px-4 py-2.5 text-sm font-medium text-white transition hover:border-[#22E58A]/50 hover:text-[#22E58A] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isExporting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-[#22E58A]" />
                {exportProgress
                  ? `Packing ${exportProgress.completed}/${exportProgress.total}...`
                  : 'Preparing ZIP...'}
              </>
            ) : (
              <>
                <Download className="h-4 w-4 text-[#22E58A]" />
                Export Archive (.zip)
              </>
            )}
          </button>
        </div>

        {exportMessage && (
          <p className="mt-3 rounded-xl border border-[#22E58A]/25 bg-[#22E58A]/10 px-3 py-2 text-xs text-[#22E58A]">
            {exportMessage}
          </p>
        )}
        {exportError && (
          <p className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {exportError}
          </p>
        )}
      </section>

      {/* Individual Photo Management */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">
              Manage Individual Photos
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Inspect or permanently remove individual entries from storage.
            </p>
          </div>
          <span className="tabular-nums text-xs text-zinc-500">
            {photos.length} total
          </span>
        </div>

        {photos.length === 0 ? (
          <p className="mt-4 text-xs text-zinc-500">
            No photos currently stored.
          </p>
        ) : (
          <div className="mt-4 max-h-72 divide-y divide-white/[0.06] overflow-y-auto rounded-xl border border-white/[0.07] bg-[#09090B]">
            {photos.map((photo) => (
              <div
                key={photo.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#111114]">
                    <PhotoThumbnail
                      src={photo.imageUrl}
                      alt={photo.originalFilename}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-xs font-medium text-white">
                        {formatCalendarDate(photo.takenDate, 'medium')}
                      </span>
                      <CategoryBadge category={photo.category} />
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                      {photo.originalFilename} · {formatFileSize(photo.fileSize)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPhotoToDelete(photo)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-red-500/20 bg-red-500/5 px-2.5 py-1.5 text-xs font-medium text-red-400 transition hover:bg-red-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Danger Zone: Delete All Data */}
      <section className="rounded-2xl border border-red-500/25 bg-red-500/[0.03] p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
            <div>
              <h2 className="text-base font-semibold text-white">Delete All Data</h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                Permanently erase every progress photo, note, and preference from storage. Consider exporting a backup first.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowDeleteAllConfirm(true)}
            disabled={photos.length === 0}
            className="shrink-0 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            Delete All Data
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={photoToDelete !== null}
        title="Delete progress photo?"
        description={
          photoToDelete
            ? `Permanently delete ${photoToDelete.originalFilename} from ${formatCalendarDate(photoToDelete.takenDate)}?`
            : ''
        }
        confirmLabel="Delete Photo"
        isLoading={isDeletingPhoto}
        errorMessage={deletePhotoError}
        onConfirm={handleConfirmDeleteSingle}
        onCancel={() => {
          setDeletePhotoError(null);
          setPhotoToDelete(null);
        }}
      />

      <ConfirmDialog
        open={showDeleteAllConfirm}
        title="Delete all progress data?"
        description={`This will permanently delete all ${photos.length} progress ${photos.length === 1 ? 'photo' : 'photos'} and metadata. This action cannot be reversed.`}
        confirmLabel="Erase Everything"
        requireTypedText="DELETE"
        isLoading={isDeletingAll}
        errorMessage={deleteAllError}
        onConfirm={handleConfirmDeleteAll}
        onCancel={() => {
          setDeleteAllError(null);
          setShowDeleteAllConfirm(false);
        }}
      />
    </div>
  );
}
