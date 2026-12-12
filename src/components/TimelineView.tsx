import { useMemo, useState } from 'react';
import {
  Calendar,
  Columns2,
  Filter,
  Images,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  PHOTO_CATEGORIES,
  type PhotoCategory,
  type ProgressPhoto,
} from '../types/physique';
import {
  daysBetweenCalendarDates,
  formatCalendarDate,
  formatDurationSummary,
  formatYearMonth,
  getYearKey,
  getYearMonthKey,
} from '../utils/date';
import { CategoryBadge } from './CategoryBadge';
import { ConfirmDialog } from './ConfirmDialog';
import { PhotoThumbnail } from './PhotoThumbnail';

interface TimelineViewProps {
  photos: ProgressPhoto[];
  onOpenUpload: () => void;
  onSelectPhoto: (photo: ProgressPhoto) => void;
  onDeletePhoto: (id: string) => Promise<void>;
  onComparePhoto: (photo: ProgressPhoto) => void;
}

const MONTH_OPTIONS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

export function TimelineView({
  photos,
  onOpenUpload,
  onSelectPhoto,
  onDeletePhoto,
  onComparePhoto,
}: TimelineViewProps) {
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<PhotoCategory | 'All'>('All');
  const [pendingDeletePhoto, setPendingDeletePhoto] = useState<ProgressPhoto | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const p of photos) {
      years.add(getYearKey(p.takenDate));
    }
    return Array.from(years).sort((a, b) => a.localeCompare(b));
  }, [photos]);

  const filteredPhotos = useMemo(() => {
    // Input photos are already sorted chronologically oldest -> newest
    return photos.filter((photo) => {
      if (selectedYear !== 'all' && getYearKey(photo.takenDate) !== selectedYear) {
        return false;
      }
      if (selectedMonth !== 'all' && photo.takenDate.slice(5, 7) !== selectedMonth) {
        return false;
      }
      if (selectedCategory !== 'All' && photo.category !== selectedCategory) {
        return false;
      }
      return true;
    });
  }, [photos, selectedYear, selectedMonth, selectedCategory]);

  const groupedByMonth = useMemo(() => {
    const groups: Array<{
      yearMonth: string;
      title: string;
      photos: ProgressPhoto[];
    }> = [];

    const map = new Map<string, ProgressPhoto[]>();
    for (const photo of filteredPhotos) {
      const ym = getYearMonthKey(photo.takenDate);
      const list = map.get(ym);
      if (list) {
        list.push(photo);
      } else {
        const nextList = [photo];
        map.set(ym, nextList);
        groups.push({
          yearMonth: ym,
          title: formatYearMonth(ym),
          photos: nextList,
        });
      }
    }
    return groups;
  }, [filteredPhotos]);

  const firstPhotoDate = photos.length > 0 ? photos[0].takenDate : null;
  const hasActiveFilters =
    selectedYear !== 'all' || selectedMonth !== 'all' || selectedCategory !== 'All';

  const resetFilters = () => {
    setSelectedYear('all');
    setSelectedMonth('all');
    setSelectedCategory('All');
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeletePhoto) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      await onDeletePhoto(pendingDeletePhoto.id);
      setPendingDeletePhoto(null);
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : 'Failed to delete photo.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Progress Timeline
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Chronological journey from Day 1 to your latest check-in (oldest to newest).
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenUpload}
          className="hidden items-center gap-2 rounded-xl bg-[#22E58A] px-4 py-2.5 text-sm font-semibold text-[#04130B] transition hover:bg-[#1cd47d] sm:inline-flex"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          Upload Photos
        </button>
      </div>

      {/* Filters Toolbar */}
      {photos.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#111114] p-3.5 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
            <span className="mr-1 inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-zinc-400">
              <Filter className="h-3.5 w-3.5" />
              Pose:
            </span>
            {(['All', ...PHOTO_CATEGORIES] as const).map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[38px] shrink-0 rounded-xl border px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                    active
                      ? 'border-[#22E58A]/45 bg-[#22E58A]/15 text-[#22E58A]'
                      : 'border-white/[0.08] bg-[#09090B] text-zinc-400 hover:border-white/[0.16] hover:text-zinc-200'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="min-h-[38px] rounded-xl border border-white/[0.1] bg-[#09090B] px-3 py-1.5 text-xs text-zinc-200 focus:border-[#22E58A] focus:outline-none"
            >
              <option value="all">All Years</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="min-h-[38px] rounded-xl border border-white/[0.1] bg-[#09090B] px-3 py-1.5 text-xs text-zinc-200 focus:border-[#22E58A] focus:outline-none"
            >
              <option value="all">All Months</option>
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-white/[0.1] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.05]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}

            <span className="ml-auto tabular-nums text-xs text-zinc-500">
              {filteredPhotos.length} of {photos.length}
            </span>
          </div>
        </div>
      )}

      {/* Timeline Content */}
      {photos.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.12] bg-[#111114]/70 px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#17171B] text-[#22E58A]">
            <Images className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-white">
            No timeline entries yet
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-zinc-400">
            Upload your gym progress photos to see them grouped chronologically by month and year.
          </p>
          <button
            type="button"
            onClick={onOpenUpload}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#22E58A] px-5 py-2.5 text-sm font-semibold text-[#04130B] transition hover:bg-[#1cd47d]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            Upload Photos
          </button>
        </div>
      ) : filteredPhotos.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#111114] px-6 py-12 text-center">
          <p className="text-sm font-medium text-white">
            No photos match the current filters.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-3 rounded-xl border border-white/[0.1] px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.05]"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="relative space-y-8 pl-4 sm:pl-6">
          {/* Vertical timeline rail */}
          <div className="absolute bottom-2 left-1.5 top-2 w-px bg-white/[0.08] sm:left-2.5" />

          {groupedByMonth.map((group) => {
            const firstInGroup = group.photos[0];
            const elapsedFromStart =
              firstPhotoDate && firstInGroup
                ? daysBetweenCalendarDates(firstPhotoDate, firstInGroup.takenDate)
                : 0;

            return (
              <section key={group.yearMonth} className="relative">
                {/* Month Marker */}
                <div className="mb-4 flex items-center gap-3">
                  <span className="absolute -left-[13px] flex h-2.5 w-2.5 rounded-full border-2 border-[#09090B] bg-[#22E58A] sm:-left-[17px]" />
                  <h2 className="text-base font-semibold text-white">{group.title}</h2>
                  <span className="rounded-md border border-white/[0.08] bg-[#111114] px-2 py-0.5 tabular-nums text-[11px] text-zinc-400">
                    {group.photos.length}{' '}
                    {group.photos.length === 1 ? 'photo' : 'photos'}
                  </span>
                  {elapsedFromStart > 0 && (
                    <span className="tabular-nums text-xs text-zinc-500">
                      +{formatDurationSummary(elapsedFromStart)} from Day 1
                    </span>
                  )}
                </div>

                {/* Group Grid */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
                  {group.photos.map((photo) => {
                    const dayNum = firstPhotoDate
                      ? Math.max(
                          1,
                          daysBetweenCalendarDates(firstPhotoDate, photo.takenDate) + 1
                        )
                      : 1;

                    return (
                      <article
                        key={photo.id}
                        className="group flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111114] transition hover:border-white/[0.18]"
                      >
                        <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#070709]">
                          <button
                            type="button"
                            onClick={() => onSelectPhoto(photo)}
                            className="block h-full w-full text-left focus:outline-none"
                            aria-label={`View progress photo from ${formatCalendarDate(photo.takenDate)}`}
                          >
                            <PhotoThumbnail
                              src={photo.imageUrl}
                              alt={`${photo.category} progress on ${formatCalendarDate(photo.takenDate)}`}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                            />
                          </button>

                          <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5">
                            <CategoryBadge category={photo.category} />
                          </div>

                          <div className="pointer-events-none absolute bottom-2.5 left-3 rounded-md bg-black/70 px-2 py-0.5 tabular-nums text-[11px] font-medium text-zinc-200 backdrop-blur">
                            Day {dayNum}
                          </div>

                          {/* Hover Quick Actions */}
                          <div className="absolute right-2.5 top-2.5 flex items-center gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() => onComparePhoto(photo)}
                              title="Use in Before & After comparison"
                              aria-label="Compare photo"
                              className="rounded-lg border border-white/[0.12] bg-black/75 p-1.5 text-zinc-200 backdrop-blur transition hover:border-[#22E58A]/50 hover:text-[#22E58A]"
                            >
                              <Columns2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeletePhoto(photo)}
                              title="Delete photo"
                              aria-label="Delete photo"
                              className="rounded-lg border border-white/[0.12] bg-black/75 p-1.5 text-zinc-300 backdrop-blur transition hover:border-red-500/40 hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectPhoto(photo)}
                          className="flex flex-1 flex-col justify-between p-3.5 text-left"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 tabular-nums text-sm font-medium text-white">
                                <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                                {formatCalendarDate(photo.takenDate, 'medium')}
                              </span>
                              <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                                {photo.dateSource}
                              </span>
                            </div>
                            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                              {photo.notes || 'Click to view full quality or add notes'}
                            </p>
                          </div>
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={pendingDeletePhoto !== null}
        title="Delete progress photo?"
        description={
          pendingDeletePhoto
            ? `Permanently delete the ${pendingDeletePhoto.category} photo from ${formatCalendarDate(pendingDeletePhoto.takenDate)}?`
            : ''
        }
        confirmLabel="Delete Photo"
        isLoading={isDeleting}
        errorMessage={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeleteError(null);
          setPendingDeletePhoto(null);
        }}
      />
    </div>
  );
}
