import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Camera,
  CheckCircle2,
  FileWarning,
  Images,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  PHOTO_CATEGORIES,
  type CreatePhotoInput,
  type PhotoCategory,
  type ProgressPhoto,
  type UploadDraft,
} from '../types/physique';
import {
  formatCalendarDate,
  formatFileSize,
  isFutureCalendarDate,
  isValidCalendarDate,
  todayLocalCalendarDate,
} from '../utils/date';
import { extractPhotoExifDate } from '../utils/exif';
import {
  computeFileFingerprint,
  readImageDimensions,
  validateImageFile,
} from '../utils/validation';
import { useDialogFocus } from '../hooks/useDialogFocus';

interface PhotoUploadModalProps {
  open: boolean;
  defaultCategory: PhotoCategory;
  existingPhotos?: ProgressPhoto[];
  onClose: () => void;
  onUploadSingle?: (item: CreatePhotoInput) => Promise<void>;
  onUploadBatch: (
    items: CreatePhotoInput[],
    onItemProgress?: (completed: number, total: number) => void
  ) => Promise<void>;
}

function getFileModifiedCalendarDate(file: File): string | null {
  if (!file.lastModified || file.lastModified <= 0) return null;
  const dt = new Date(file.lastModified);
  if (Number.isNaN(dt.getTime()) || dt.getFullYear() < 1990) return null;
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function PhotoUploadModal({
  open,
  defaultCategory,
  existingPhotos = [],
  onClose,
  onUploadSingle,
  onUploadBatch,
}: PhotoUploadModalProps) {
  const [drafts, setDrafts] = useState<UploadDraft[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState<string | null>(null);
  const [bulkDate, setBulkDate] = useState('');

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const processQueueRef = useRef<Promise<void>>(Promise.resolve());
  const dialogRef = useDialogFocus<HTMLDivElement>(open);
  const draftsRef = useRef<UploadDraft[]>([]);
  draftsRef.current = drafts;

  const maxDate = useMemo(() => todayLocalCalendarDate(), []);

  const clearAllDrafts = useCallback(() => {
    for (const draft of draftsRef.current) {
      URL.revokeObjectURL(draft.previewUrl);
    }
    setDrafts([]);
    setBulkDate('');
    setSubmitError(null);
    setDuplicateNotice(null);
    setUploadProgress(null);
  }, []);

  useEffect(() => {
    if (!open) {
      clearAllDrafts();
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isUploading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isUploading, onClose, clearAllDrafts]);

  const processFilesNow = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      setSubmitError(null);
      setDuplicateNotice(null);

      const seenKeys = new Set(
        draftsRef.current.map(
          (d) => `${d.file.name}:${d.file.size}:${d.file.lastModified}`
        )
      );
      const uniqueFiles: File[] = [];
      const skippedNames: string[] = [];

      for (const file of files) {
        const key = `${file.name}:${file.size}:${file.lastModified}`;
        if (seenKeys.has(key)) {
          skippedNames.push(file.name);
          continue;
        }
        seenKeys.add(key);
        uniqueFiles.push(file);
      }

      if (uniqueFiles.length === 0) {
        if (skippedNames.length > 0) {
          setDuplicateNotice(
            `Skipped duplicate selection: ${skippedNames.join(', ')}`
          );
        }
        return;
      }

      const initialDrafts: UploadDraft[] = uniqueFiles.map((file) => ({
        clientId: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
        takenDate: null,
        takenTime: null,
        dateSource: null,
        exifStatus: 'parsing',
        exifLabel: null,
        category: defaultCategory,
        notes: '',
        width: null,
        height: null,
        contentHash: null,
        validatedMimeType: null,
        validationError: null,
        uploadStatus: 'idle',
        uploadError: null,
      }));

      setDrafts((prev) => [...prev, ...initialDrafts]);

      const existingHashes = new Set(
        existingPhotos
          .map((p) => p.contentHash)
          .filter((h): h is string => Boolean(h))
      );

      const queuedHashes = new Set(
        draftsRef.current.map((draft) => draft.contentHash).filter(Boolean)
      );
      for (const hash of existingHashes) queuedHashes.add(hash);

      // Bound memory use: SHA-256 requires a full input buffer, so process one
      // image at a time instead of allocating buffers for the entire batch.
      for (const draft of initialDrafts) {
        try {
          const [validation, exif, contentHash] = await Promise.all([
            validateImageFile(draft.file),
            extractPhotoExifDate(draft.file),
            computeFileFingerprint(draft.file),
          ]);
          const isDuplicate = queuedHashes.has(contentHash);
          queuedHashes.add(contentHash);
          let effectiveError = !validation.valid
            ? validation.error
            : isDuplicate
              ? existingHashes.has(contentHash)
                ? 'This exact photo is already in your vault.'
                : 'Duplicate copy already in your upload queue.'
              : null;
          let dimensions = { width: null as number | null, height: null as number | null };
          if (!effectiveError) {
            dimensions = await readImageDimensions(draft.file);
            if (!dimensions.width || !dimensions.height) {
              effectiveError = 'This file could not be decoded as an image by this browser.';
            }
          }

          setDrafts((prev) =>
            prev.map((item) => {
              if (item.clientId !== draft.clientId) return item;
              const keepManual = item.dateSource === 'manual' && Boolean(item.takenDate);
              return {
                ...item,
                contentHash,
                validatedMimeType: validation.mimeType,
                validationError: effectiveError,
                exifStatus: exif.status,
                exifLabel: exif.label,
                takenDate: keepManual ? item.takenDate : exif.status === 'found' ? exif.takenDate : null,
                takenTime: keepManual ? item.takenTime : exif.status === 'found' ? exif.takenTime : null,
                dateSource: keepManual ? item.dateSource : exif.status === 'found' ? 'exif' : null,
                width: dimensions.width,
                height: dimensions.height,
              };
            })
          );
        } catch (error) {
          setDrafts((prev) => prev.map((item) => item.clientId === draft.clientId
            ? { ...item, exifStatus: 'invalid', validationError: error instanceof Error ? `Could not read this file: ${error.message}` : 'Could not read this file.' }
            : item));
        }
      }

      if (skippedNames.length > 0) {
        setDuplicateNotice(
          `Skipped duplicate selection: ${skippedNames.join(', ')}`
        );
      }
    },
    [defaultCategory, existingPhotos]
  );

  const processFiles = useCallback((fileList: FileList | File[]) => {
    const task = processQueueRef.current.then(() => processFilesNow(fileList));
    processQueueRef.current = task.catch(() => undefined);
    return task.catch((error) => {
      setSubmitError(error instanceof Error ? error.message : 'Could not process selected files.');
    });
  }, [processFilesNow]);

  const removeDraft = (clientId: string) => {
    setDrafts((prev) => {
      const target = prev.find((d) => d.clientId === clientId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((d) => d.clientId !== clientId);
    });
  };

  const updateDraft = (clientId: string, patch: Partial<UploadDraft>) => {
    setDrafts((prev) =>
      prev.map((d) => (d.clientId === clientId ? { ...d, ...patch } : d))
    );
  };

  const applyBulkDateToMissing = () => {
    if (!bulkDate) return;
    setDrafts((prev) =>
      prev.map((d) =>
        d.validationError === null && !d.takenDate
          ? {
              ...d,
              takenDate: bulkDate,
              dateSource: 'manual',
            }
          : d
      )
    );
  };

  const applyCategoryToAll = (category: PhotoCategory) => {
    setDrafts((prev) =>
      prev.map((d) => (d.uploadStatus === 'uploaded' ? d : { ...d, category }))
    );
  };

  const pendingDrafts = drafts.filter(
    (d) => d.validationError === null && d.uploadStatus !== 'uploaded'
  );
  const invalidDrafts = drafts.filter((d) => d.validationError !== null);
  const failedUploadCount = pendingDrafts.filter(
    (d) => d.uploadStatus === 'error'
  ).length;
  const parsingCount = pendingDrafts.filter((d) => d.exifStatus === 'parsing').length;
  const missingDateCount = pendingDrafts.filter(
    (d) =>
      !d.takenDate ||
      !isValidCalendarDate(d.takenDate) ||
      isFutureCalendarDate(d.takenDate, 1)
  ).length;

  const canSubmit =
    !isUploading &&
    pendingDrafts.length > 0 &&
    invalidDrafts.length === 0 &&
    parsingCount === 0 &&
    missingDateCount === 0;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitError(null);
    setIsUploading(true);
    setUploadProgress({ completed: 0, total: pendingDrafts.length });

    try {
      if (onUploadSingle) {
        let completed = 0;
        let hasFailure = false;

        for (const draft of pendingDrafts) {
          updateDraft(draft.clientId, {
            uploadStatus: 'uploading',
            uploadError: null,
          });
          try {
            await onUploadSingle({
              file: draft.file,
              validatedMimeType: draft.validatedMimeType ?? undefined,
              takenDate: draft.takenDate!,
              takenTime: draft.takenTime,
              dateSource: draft.dateSource ?? 'manual',
              category: draft.category,
              notes: draft.notes,
              contentHash: draft.contentHash,
              width: draft.width,
              height: draft.height,
            });
            completed += 1;
            setUploadProgress({ completed, total: pendingDrafts.length });
            updateDraft(draft.clientId, { uploadStatus: 'uploaded', uploadError: null });
          } catch (itemError) {
            hasFailure = true;
            updateDraft(draft.clientId, {
              uploadStatus: 'error',
              uploadError:
                itemError instanceof Error ? itemError.message : 'Upload interrupted.',
            });
          }
        }

        if (hasFailure) {
          setSubmitError(
            'Some photos were interrupted during upload. Saved photos remain in your vault — tap Retry Remaining when connected.'
          );
          return;
        }
      } else {
        const inputs: CreatePhotoInput[] = pendingDrafts.map((d) => ({
          file: d.file,
          validatedMimeType: d.validatedMimeType ?? undefined,
          takenDate: d.takenDate!,
          takenTime: d.takenTime,
          dateSource: d.dateSource ?? 'manual',
          category: d.category,
          notes: d.notes,
          contentHash: d.contentHash,
          width: d.width,
          height: d.height,
        }));

        await onUploadBatch(inputs, (completed, total) => {
          setUploadProgress({ completed, total });
        });
      }

      clearAllDrafts();
      onClose();
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Failed to upload photos.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  if (!open) return null;

  const submitLabel = isUploading
    ? 'Uploading...'
    : failedUploadCount > 0
      ? `Retry Remaining (${pendingDrafts.length})`
      : pendingDrafts.length > 1
        ? `Upload ${pendingDrafts.length} Photos`
        : 'Upload Photo';

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void processFiles(e.dataTransfer.files);
        }}
        className={`flex h-[100dvh] w-full flex-col overflow-hidden bg-[#111114] pt-[env(safe-area-inset-top)] shadow-2xl sm:h-auto sm:max-h-[92vh] sm:max-w-3xl sm:rounded-2xl sm:border sm:pt-0 ${
          isDragging ? 'sm:border-[#22E58A]' : 'sm:border-white/[0.1]'
        }`}
      >
        {/* Hidden Inputs: Gallery (first, multi-select) & Native Camera Capture */}
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              void processFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              void processFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 id="upload-modal-title" className="text-base font-semibold text-white sm:text-lg">
              Upload Progress Photos
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-400 sm:text-xs">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#22E58A]" />
              <span className="truncate">EXIF dates auto-detected · Original quality preserved</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-zinc-400 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
            aria-label="Close upload modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {/* Primary Mobile Actions: Take Photo vs Choose from Gallery */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={isUploading}
              className="flex min-h-[80px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#22E58A]/35 bg-[#22E58A]/10 px-3 py-3 text-center transition active:scale-[0.98] hover:bg-[#22E58A]/15 disabled:opacity-50"
            >
              <Camera className="h-5 w-5 text-[#22E58A]" />
              <span className="text-sm font-semibold text-white">Take Photo</span>
              <span className="text-[11px] text-zinc-400">Open camera</span>
            </button>

            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              disabled={isUploading}
              className="flex min-h-[80px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/[0.12] bg-[#09090B] px-3 py-3 text-center transition active:scale-[0.98] hover:border-white/[0.24] disabled:opacity-50"
            >
              <Images className="h-5 w-5 text-[#22E58A]" />
              <span className="text-sm font-semibold text-white">Choose from Gallery</span>
              <span className="text-[11px] text-zinc-400">Single or multiple</span>
            </button>
          </div>

          <p className="mt-2.5 hidden text-center text-[11px] text-zinc-500 sm:block">
            You can also drag &amp; drop JPEG, PNG, WebP, or AVIF files anywhere in this sheet (up to 25 MB each).
          </p>

          {/* Duplicate Notice */}
          {duplicateNotice && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3.5 py-2.5 text-xs text-amber-200">
              <span>{duplicateNotice}</span>
              <button
                type="button"
                onClick={() => setDuplicateNotice(null)}
                className="rounded p-1 text-amber-300 transition hover:bg-white/10"
                aria-label="Dismiss duplicate notice"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Batch Tools when drafts exist */}
          {pendingDrafts.length > 0 && (
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#16161A] p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-zinc-300">
                    {pendingDrafts.length} {pendingDrafts.length === 1 ? 'photo' : 'photos'} pending
                  </span>
                  {missingDateCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                      <AlertCircle className="h-3 w-3" />
                      {missingDateCount} {missingDateCount === 1 ? 'needs' : 'need'} date
                    </span>
                  )}
                </div>

                {drafts.length > 1 && (
                  <button
                    type="button"
                    onClick={clearAllDrafts}
                    disabled={isUploading}
                    className="rounded-lg border border-white/[0.08] bg-[#09090B] px-2.5 py-1 text-[11px] font-medium text-zinc-400 transition hover:border-red-500/35 hover:text-red-300 disabled:opacity-40 sm:hidden"
                  >
                    Clear queue
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {missingDateCount > 0 && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={bulkDate}
                      max={maxDate}
                      onChange={(e) => setBulkDate(e.target.value)}
                      aria-label="Date to apply to undated photos"
                      className="min-h-[36px] rounded-lg border border-white/[0.1] bg-[#09090B] px-2.5 py-1 text-xs text-white focus:border-[#22E58A] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={applyBulkDateToMissing}
                      disabled={!bulkDate}
                      className="min-h-[36px] rounded-lg border border-white/[0.1] bg-white/[0.05] px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.1] disabled:opacity-40"
                    >
                      Apply
                    </button>
                  </div>
                )}

                {pendingDrafts.length > 1 && (
                  <div className="flex items-center gap-1">
                    <span className="mr-1 text-xs text-zinc-500">All:</span>
                    {PHOTO_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        aria-label={`Set all photos to ${cat}`}
                        onClick={() => applyCategoryToAll(cat)}
                        className="min-h-[32px] rounded-md border border-white/[0.08] bg-[#09090B] px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-white/[0.18] hover:text-white"
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}

                {drafts.length > 1 && (
                  <button
                    type="button"
                    onClick={clearAllDrafts}
                    disabled={isUploading}
                    className="hidden rounded-lg border border-white/[0.08] bg-[#09090B] px-2.5 py-1 text-[11px] font-medium text-zinc-400 transition hover:border-red-500/35 hover:text-red-300 disabled:opacity-40 sm:inline-flex"
                  >
                    Clear queue
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Queued Photos List */}
          {drafts.length > 0 && (
            <div className="mt-4 space-y-3">
              {drafts.map((draft) => {
                const fileModDate = getFileModifiedCalendarDate(draft.file);
                const needsDate =
                  draft.validationError === null &&
                  draft.exifStatus !== 'parsing' &&
                  !draft.takenDate;
                const isSaved = draft.uploadStatus === 'uploaded';
                const isItemUploading = draft.uploadStatus === 'uploading';

                return (
                  <div
                    key={draft.clientId}
                    className={`rounded-2xl border p-3.5 transition sm:p-4 ${
                      draft.validationError || draft.uploadStatus === 'error'
                        ? 'border-red-500/35 bg-red-500/[0.04]'
                        : isSaved
                          ? 'border-[#22E58A]/35 bg-[#22E58A]/[0.04]'
                          : needsDate
                            ? 'border-amber-400/35 bg-[#16161A]'
                            : 'border-white/[0.08] bg-[#16161A]'
                    }`}
                  >
                    <div className="flex flex-col gap-3.5 sm:flex-row sm:gap-4">
                      {/* Thumbnail */}
                      <div className="flex items-center gap-3 sm:block">
                        <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl border border-white/[0.08] bg-[#09090B] sm:h-40 sm:w-32">
                          {draft.validationError ? (
                            <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center text-red-400">
                              <FileWarning className="h-5 w-5" />
                            </div>
                          ) : (
                            <img
                              src={draft.previewUrl}
                              alt={draft.file.name}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>

                        {/* Mobile compact header next to thumbnail */}
                        <div className="min-w-0 flex-1 sm:hidden">
                          <div className="flex items-start justify-between gap-2">
                            <p className="truncate text-sm font-medium text-white">
                              {draft.file.name}
                            </p>
                            {!isSaved && (
                              <button
                                type="button"
                                onClick={() => removeDraft(draft.clientId)}
                                disabled={isUploading}
                                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/[0.06] hover:text-red-400 disabled:opacity-40"
                                aria-label={`Remove ${draft.file.name}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                          <p className="mt-0.5 tabular-nums text-xs text-zinc-500">
                            {formatFileSize(draft.file.size)}
                            {draft.width && draft.height
                              ? ` · ${draft.width}×${draft.height}px`
                              : ''}
                          </p>
                        </div>
                      </div>

                      {/* Controls */}
                      <div className="min-w-0 flex-1">
                        <div className="hidden items-start justify-between gap-3 sm:flex">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">
                              {draft.file.name}
                            </p>
                            <p className="mt-0.5 tabular-nums text-xs text-zinc-500">
                              {formatFileSize(draft.file.size)}
                              {draft.width && draft.height
                                ? ` · ${draft.width}×${draft.height}px`
                                : ''}
                              {' · Original quality'}
                            </p>
                          </div>

                          {!isSaved && (
                            <button
                              type="button"
                              onClick={() => removeDraft(draft.clientId)}
                              disabled={isUploading}
                              className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/[0.06] hover:text-red-400 disabled:opacity-40"
                              aria-label={`Remove ${draft.file.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>

                        {isSaved ? (
                          <div className="mt-2 flex items-center gap-2 text-xs font-medium text-[#22E58A]">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Saved on {formatCalendarDate(draft.takenDate!)}</span>
                          </div>
                        ) : draft.validationError ? (
                          <div className="mt-2 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                            {draft.validationError}
                          </div>
                        ) : (
                          <>
                            {draft.uploadStatus === 'error' && draft.uploadError && (
                              <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                                {draft.uploadError}
                              </div>
                            )}

                            {/* EXIF & Date Picker Row */}
                            <div className="grid gap-3 sm:mt-3 sm:grid-cols-2">
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <label
                                    htmlFor={`date-${draft.clientId}`}
                                    className="flex items-center gap-1.5 text-xs font-medium text-zinc-300"
                                  >
                                    <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                                    Photo Date
                                  </label>
                                  {draft.exifStatus === 'parsing' && (
                                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                      Reading EXIF...
                                    </span>
                                  )}
                                  {draft.exifStatus === 'found' && draft.dateSource === 'exif' && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#22E58A]">
                                      <CheckCircle2 className="h-3 w-3" />
                                      {draft.exifLabel ?? 'EXIF detected'}
                                    </span>
                                  )}
                                  {draft.exifStatus === 'found' && draft.dateSource === 'manual' && (
                                    <span className="text-[11px] text-zinc-400">
                                      Edited manually
                                    </span>
                                  )}
                                </div>

                                <input
                                  id={`date-${draft.clientId}`}
                                  type="date"
                                  value={draft.takenDate ?? ''}
                                  max={maxDate}
                                  required
                                  disabled={isItemUploading}
                                  onChange={(e) => {
                                    const val = e.target.value || null;
                                    updateDraft(draft.clientId, {
                                      takenDate: val,
                                      dateSource: val ? 'manual' : null,
                                    });
                                  }}
                                  className={`mt-1.5 min-h-[44px] w-full rounded-xl border bg-[#09090B] px-3 py-2 text-base text-white focus:outline-none sm:min-h-[40px] sm:text-sm ${
                                    needsDate
                                      ? 'border-amber-400/60 focus:border-amber-400'
                                      : 'border-white/[0.1] focus:border-[#22E58A]'
                                  }`}
                                />

                                {needsDate && (
                                  <div className="mt-1.5 space-y-1">
                                    <p className="text-[11px] text-amber-300">
                                      {draft.exifStatus === 'invalid'
                                        ? 'EXIF date looked invalid. Please select the date manually.'
                                        : 'No EXIF date found in this image. Please select the date.'}
                                    </p>
                                    {fileModDate && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateDraft(draft.clientId, {
                                            takenDate: fileModDate,
                                            dateSource: 'manual',
                                          })
                                        }
                                        className="text-[11px] text-zinc-400 underline decoration-zinc-600 underline-offset-2 transition hover:text-zinc-200"
                                      >
                                        Use file modified date ({formatCalendarDate(fileModDate)})
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Category */}
                              <div>
                                <span className="block text-xs font-medium text-zinc-300">
                                  Category
                                </span>
                                <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                                  {PHOTO_CATEGORIES.map((category) => {
                                    const active = draft.category === category;
                                    return (
                                      <button
                                        key={category}
                                        type="button"
                                        disabled={isItemUploading}
                                        onClick={() =>
                                          updateDraft(draft.clientId, { category })
                                        }
                                        className={`min-h-[44px] rounded-xl border px-2 py-2 text-xs font-medium transition active:scale-95 sm:min-h-[40px] ${
                                          active
                                            ? 'border-[#22E58A]/50 bg-[#22E58A]/15 text-[#22E58A]'
                                            : 'border-white/[0.08] bg-[#09090B] text-zinc-400 hover:border-white/[0.16] hover:text-zinc-200'
                                        }`}
                                      >
                                        {category}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>

                            {/* Notes */}
                            <div className="mt-3">
                              <label
                                htmlFor={`notes-${draft.clientId}`}
                                className="block text-xs font-medium text-zinc-400"
                              >
                                Notes (optional)
                              </label>
                              <input
                                id={`notes-${draft.clientId}`}
                                type="text"
                                value={draft.notes}
                                disabled={isItemUploading}
                                onChange={(e) =>
                                  updateDraft(draft.clientId, { notes: e.target.value })
                                }
                                placeholder="e.g. Morning fasted check-in, post-push pump..."
                                maxLength={500}
                                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-base text-white placeholder:text-zinc-600 focus:border-[#22E58A]/70 focus:outline-none sm:min-h-[40px] sm:text-sm"
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {submitError && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300 sm:text-sm">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}
        </div>

        {/* Sticky Bottom Footer with Safe Area Padding */}
        <div className="flex flex-col gap-3 border-t border-white/[0.08] bg-[#0E0E11] px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
          <div className="text-xs text-zinc-400">
            {isUploading && uploadProgress ? (
              <span className="inline-flex items-center gap-2 text-[#22E58A]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Uploading {uploadProgress.completed} of {uploadProgress.total}...
              </span>
            ) : invalidDrafts.length > 0 ? (
              <span className="text-red-400">
                Remove invalid files before uploading.
              </span>
            ) : missingDateCount > 0 ? (
              <span className="text-amber-300">
                Select dates for {missingDateCount}{' '}
                {missingDateCount === 1 ? 'photo' : 'photos'} to continue.
              </span>
            ) : pendingDrafts.length > 0 ? (
              <span>
                Ready to save {pendingDrafts.length}{' '}
                {pendingDrafts.length === 1 ? 'original photo' : 'original photos'}.
              </span>
            ) : (
              <span>Take a photo or choose from your gallery.</span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
            <button
              type="button"
              onClick={onClose}
              disabled={isUploading}
              className="min-h-[44px] rounded-xl border border-white/[0.1] px-4 py-2 text-sm font-medium text-zinc-300 transition hover:bg-white/[0.05] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={!canSubmit}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#22E58A] px-4 py-2 text-sm font-semibold text-[#04130B] transition active:scale-[0.98] hover:bg-[#1cd47d] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {failedUploadCount > 0 ? (
                <RefreshCw className="h-4 w-4" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {submitLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
