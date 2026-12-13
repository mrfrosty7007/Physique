import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Columns2,
  FileImage,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import {
  PHOTO_CATEGORIES,
  type PhotoCategory,
  type ProgressPhoto,
  type UpdatePhotoInput,
} from '../types/physique';
import {
  daysBetweenCalendarDates,
  formatCalendarDate,
  formatFileSize,
  isFutureCalendarDate,
  isValidCalendarDate,
  todayLocalCalendarDate,
} from '../utils/date';
import { CategoryBadge } from './CategoryBadge';
import { ConfirmDialog } from './ConfirmDialog';
import { useDialogFocus } from '../hooks/useDialogFocus';

interface PhotoDetailModalProps {
  photo: ProgressPhoto | null;
  allPhotos: ProgressPhoto[];
  firstPhotoDate: string | null;
  onClose: () => void;
  onSelectPhoto: (photo: ProgressPhoto) => void;
  onSaveEdit: (input: UpdatePhotoInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onComparePhoto: (photo: ProgressPhoto) => void;
}

export function PhotoDetailModal({
  photo,
  allPhotos,
  firstPhotoDate,
  onClose,
  onSelectPhoto,
  onSaveEdit,
  onDelete,
  onComparePhoto,
}: PhotoDetailModalProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editDate, setEditDate] = useState('');
  const [editCategory, setEditCategory] = useState<PhotoCategory>('Front');
  const [editNotes, setEditNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const dialogRef = useDialogFocus<HTMLDivElement>(photo !== null);

  const currentIndex = photo
    ? allPhotos.findIndex((item) => item.id === photo.id)
    : -1;
  const prevPhoto = currentIndex > 0 ? allPhotos[currentIndex - 1] : null;
  const nextPhoto =
    currentIndex >= 0 && currentIndex < allPhotos.length - 1
      ? allPhotos[currentIndex + 1]
      : null;

  useEffect(() => {
    if (!photo) return;
    setEditDate(photo.takenDate);
    setEditCategory(photo.category);
    setEditNotes(photo.notes);
    setIsEditing(false);
    setSaveError(null);
    setDeleteError(null);
    setShowDeleteConfirm(false);
  }, [photo?.id, photo?.takenDate, photo?.category, photo?.notes]);

  useEffect(() => {
    if (!photo) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (showDeleteConfirm || isSaving || isDeleting) return;
      if (e.key === 'Escape') {
        if (isEditing) {
          setIsEditing(false);
        } else {
          onClose();
        }
        return;
      }
      if (!isEditing && e.key === 'ArrowLeft' && prevPhoto) {
        onSelectPhoto(prevPhoto);
      }
      if (!isEditing && e.key === 'ArrowRight' && nextPhoto) {
        onSelectPhoto(nextPhoto);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    photo,
    showDeleteConfirm,
    isSaving,
    isDeleting,
    isEditing,
    prevPhoto,
    nextPhoto,
    onClose,
    onSelectPhoto,
  ]);

  if (!photo) return null;

  const dayNumber = firstPhotoDate
    ? Math.max(1, daysBetweenCalendarDates(firstPhotoDate, photo.takenDate) + 1)
    : 1;

  const handleSave = async () => {
    if (!editDate || !isValidCalendarDate(editDate)) {
      setSaveError('Please select a valid calendar date.');
      return;
    }
    if (isFutureCalendarDate(editDate, 1)) {
      setSaveError('Photo date cannot be in the future.');
      return;
    }
    setSaveError(null);
    setIsSaving(true);
    try {
      const dateChanged = editDate !== photo.takenDate;
      await onSaveEdit({
        id: photo.id,
        takenDate: editDate,
        dateSource: dateChanged ? 'manual' : photo.dateSource,
        category: editCategory,
        notes: editNotes,
      });
      setIsEditing(false);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : 'Failed to update photo details.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    setDeleteError(null);
    setIsDeleting(true);
    try {
      await onDelete(photo.id);
      setShowDeleteConfirm(false);
      onClose();
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : 'Failed to delete photo.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-md lg:p-6"
        role="dialog"
        aria-modal="true"
        aria-label="Progress photo details"
      >
        <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0E0E11] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl lg:h-auto lg:max-h-[94vh] lg:max-w-6xl lg:flex-row lg:rounded-2xl lg:border lg:border-white/[0.1] lg:p-0">
          {/* High-resolution Image Viewer with Touch Swipe */}
          <div
            onTouchStart={(e) => {
              if (e.touches.length === 1) {
                swipeStartRef.current = {
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                };
              }
            }}
            onTouchEnd={(e) => {
              const start = swipeStartRef.current;
              swipeStartRef.current = null;
              if (!start || isEditing || e.changedTouches.length !== 1) return;
              const dx = e.changedTouches[0].clientX - start.x;
              const dy = e.changedTouches[0].clientY - start.y;
              if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
                if (dx < 0 && nextPhoto) {
                  onSelectPhoto(nextPhoto);
                } else if (dx > 0 && prevPhoto) {
                  onSelectPhoto(prevPhoto);
                }
              }
            }}
            className="relative flex min-h-0 flex-1 items-center justify-center bg-[#060608] p-3 sm:p-4 lg:min-h-[620px]"
          >
            {photo.imageUrl ? (
              <img
                src={photo.imageUrl}
                alt={`Physique progress on ${formatCalendarDate(photo.takenDate)}`}
                className="max-h-full w-auto max-w-full rounded-lg object-contain select-none lg:max-h-[78vh]"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-zinc-500">
                <FileImage className="h-8 w-8" />
                <span className="text-xs">Image preview unavailable</span>
              </div>
            )}

            {/* Mobile Top Close Button inside full-screen canvas */}
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3 top-3 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/[0.15] bg-black/75 text-white backdrop-blur transition hover:bg-black lg:hidden"
              aria-label="Close photo detail"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Prev / Next Overlay Controls */}
            {prevPhoto && (
              <button
                type="button"
                onClick={() => onSelectPhoto(prevPhoto)}
                className="absolute left-3 top-1/2 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full border border-white/[0.12] bg-black/70 text-zinc-200 backdrop-blur transition active:scale-95 hover:border-white/25 hover:bg-black"
                aria-label="Previous chronological photo"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            {nextPhoto && (
              <button
                type="button"
                onClick={() => onSelectPhoto(nextPhoto)}
                className="absolute right-3 top-1/2 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full border border-white/[0.12] bg-black/70 text-zinc-200 backdrop-blur transition active:scale-95 hover:border-white/25 hover:bg-black"
                aria-label="Next chronological photo"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            )}

            <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-lg border border-white/[0.08] bg-black/75 px-2.5 py-1 text-[11px] tabular-nums text-zinc-300 backdrop-blur">
              <span>Day {dayNumber}</span>
              <span className="text-zinc-600">·</span>
              <span>
                {currentIndex + 1} / {allPhotos.length}
              </span>
              {allPhotos.length > 1 && (
                <span className="hidden text-zinc-500 sm:inline lg:hidden">· Swipe</span>
              )}
            </div>
          </div>

          {/* Inspector Sidebar / Mobile Bottom Sheet */}
          <div className="flex max-h-[48dvh] w-full shrink-0 flex-col border-t border-white/[0.08] bg-[#111114] lg:max-h-none lg:w-[360px] lg:border-l lg:border-t-0">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3 sm:px-5 sm:py-4">
              <div className="flex items-center gap-2">
                <CategoryBadge category={photo.category} size="md" />
                <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-400">
                  {photo.dateSource === 'exif' ? 'EXIF Date' : 'Manual Date'}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="hidden rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-white lg:inline-flex"
                aria-label="Close photo detail"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:space-y-5 sm:p-5">
              {isEditing ? (
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="detail-edit-date"
                      className="block text-xs font-medium text-zinc-400"
                    >
                      Date Taken
                    </label>
                    <input
                      id="detail-edit-date"
                      type="date"
                      value={editDate}
                      max={todayLocalCalendarDate()}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-base text-white focus:border-[#22E58A] focus:outline-none sm:min-h-[40px] sm:text-sm"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-zinc-400">
                      Category
                    </span>
                    <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                      {PHOTO_CATEGORIES.map((category) => (
                        <button
                          key={category}
                          type="button"
                          onClick={() => setEditCategory(category)}
                          className={`min-h-[42px] rounded-xl border px-2 py-2 text-xs font-medium transition ${
                            editCategory === category
                              ? 'border-[#22E58A]/50 bg-[#22E58A]/15 text-[#22E58A]'
                              : 'border-white/[0.08] bg-[#09090B] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {category}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="detail-edit-notes"
                      className="block text-xs font-medium text-zinc-400"
                    >
                      Notes
                    </label>
                    <textarea
                      id="detail-edit-notes"
                      rows={3}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      maxLength={500}
                      placeholder="Add context about lighting, training block, or check-in..."
                      className="mt-1.5 w-full resize-none rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-base text-white placeholder:text-zinc-600 focus:border-[#22E58A] focus:outline-none sm:text-sm"
                    />
                  </div>

                  {saveError && (
                    <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                      {saveError}
                    </p>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleSave()}
                      disabled={isSaving}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#22E58A] px-3 py-2 text-sm font-semibold text-[#04130B] transition hover:bg-[#1cd47d] disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" />
                      {isSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditing(false);
                        setEditDate(photo.takenDate);
                        setEditCategory(photo.category);
                        setEditNotes(photo.notes);
                        setSaveError(null);
                      }}
                      disabled={isSaving}
                      className="rounded-xl border border-white/[0.1] px-3 py-2 text-sm font-medium text-zinc-300 transition hover:bg-white/[0.05]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-zinc-500">
                      <Calendar className="h-3.5 w-3.5 text-[#22E58A]" />
                      Capture Date
                    </div>
                    <p className="mt-1 text-xl font-semibold text-white">
                      {formatCalendarDate(photo.takenDate, 'long')}
                    </p>
                    <p className="mt-1 tabular-nums text-xs text-zinc-400">
                      Day {dayNumber} of your transformation timeline
                    </p>
                  </div>

                  <div>
                    <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                      Notes
                    </h3>
                    {photo.notes ? (
                      <p className="mt-1.5 whitespace-pre-wrap rounded-xl border border-white/[0.06] bg-[#09090B] p-3 text-sm leading-relaxed text-zinc-200">
                        {photo.notes}
                      </p>
                    ) : (
                      <p className="mt-1.5 text-sm italic text-zinc-600">
                        No notes recorded for this check-in.
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5">
                    <h3 className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                      Original File Metadata
                    </h3>
                    <dl className="mt-2.5 space-y-1.5 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="text-zinc-500">Filename</dt>
                        <dd className="truncate font-mono text-zinc-300" title={photo.originalFilename}>
                          {photo.originalFilename}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-zinc-500">Resolution</dt>
                        <dd className="tabular-nums text-zinc-300">
                          {photo.width && photo.height
                            ? `${photo.width} × ${photo.height} px`
                            : 'Original'}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-zinc-500">File Size</dt>
                        <dd className="tabular-nums text-zinc-300">
                          {formatFileSize(photo.fileSize)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-zinc-500">Format</dt>
                        <dd className="uppercase text-zinc-300">
                          {photo.mimeType.replace('image/', '')}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </>
              )}
            </div>

            {!isEditing && (
              <div className="space-y-2 border-t border-white/[0.08] p-4">
                <button
                  type="button"
                  onClick={() => {
                    onComparePhoto(photo);
                    onClose();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/[0.06] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/[0.1]"
                >
                  <Columns2 className="h-4 w-4 text-[#22E58A]" />
                  Compare This Photo
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.05]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Details
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-red-500/20 bg-red-500/5 px-3 py-2 text-xs font-medium text-red-400 transition hover:bg-red-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={showDeleteConfirm}
        title="Delete progress photo?"
        description={`This will permanently delete the original photo taken on ${formatCalendarDate(photo.takenDate)} and cannot be undone.`}
        confirmLabel="Delete Photo"
        isLoading={isDeleting}
        errorMessage={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeleteError(null);
          setShowDeleteConfirm(false);
        }}
      />
    </>
  );
}
