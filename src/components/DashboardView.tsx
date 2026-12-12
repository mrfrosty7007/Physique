import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Calendar,
  Camera,
  Clock,
  Columns2,
  Database,
  Download,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { NavTab, ProgressPhoto, StorageMode } from '../types/physique';
import { computeProgressAnalytics } from '../utils/analytics';
import {
  daysBetweenCalendarDates,
  formatCalendarDate,
  todayLocalCalendarDate,
} from '../utils/date';
import { CategoryBadge } from './CategoryBadge';
import { PhotoThumbnail } from './PhotoThumbnail';

interface DashboardViewProps {
  photos: ProgressPhoto[];
  storageMode: StorageMode;
  isInstallable?: boolean;
  onPromptInstall?: () => Promise<void> | void;
  onOpenUpload: () => void;
  onNavigate: (tab: NavTab) => void;
  onSelectPhoto: (photo: ProgressPhoto) => void;
  onQuickCompareLatest: () => void;
}

export function DashboardView({
  photos,
  storageMode,
  isInstallable = false,
  onPromptInstall,
  onOpenUpload,
  onNavigate,
  onSelectPhoto,
  onQuickCompareLatest,
}: DashboardViewProps) {
  const analytics = useMemo(() => computeProgressAnalytics(photos), [photos]);
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const latestPhoto = photos.length > 0 ? photos[photos.length - 1] : null;
  const recentPhotos = useMemo(() => {
    return [...photos].slice(-6).reverse();
  }, [photos]);

  const maxMonthlyCount = useMemo(() => {
    return Math.max(1, ...analytics.monthlySeries.map((m) => m.count));
  }, [analytics.monthlySeries]);

  const activeHoveredPoint = useMemo(() => {
    if (!hoveredMonth) return null;
    return analytics.monthlySeries.find((m) => m.yearMonth === hoveredMonth) ?? null;
  }, [hoveredMonth, analytics.monthlySeries]);

  const daysSinceLastUpload = useMemo(() => {
    if (!analytics.latestPhotoDate) return null;
    const diff = daysBetweenCalendarDates(
      analytics.latestPhotoDate,
      todayLocalCalendarDate()
    );
    if (diff <= 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    return `${diff}d ago`;
  }, [analytics.latestPhotoDate]);

  const latestDayNumber = useMemo(() => {
    if (!latestPhoto || !analytics.firstPhotoDate) return 1;
    return Math.max(
      1,
      daysBetweenCalendarDates(analytics.firstPhotoDate, latestPhoto.takenDate) + 1
    );
  }, [latestPhoto, analytics.firstPhotoDate]);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
            Home
          </h1>
          <p className="mt-0.5 truncate text-xs text-zinc-400 sm:text-sm">
            {analytics.totalPhotos === 0
              ? 'Ready for your Day 1 gym check-in.'
              : `${analytics.totalPhotos} ${analytics.totalPhotos === 1 ? 'photo' : 'photos'} · ${analytics.durationSummary}`}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenUpload}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-[#22E58A] px-4 py-2.5 text-sm font-semibold text-[#04130B] transition active:scale-[0.98] hover:bg-[#1cd47d]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          Upload Photos
        </button>
      </div>

      {/* Subtle Install App Pill when installable */}
      {isInstallable && onPromptInstall && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#22E58A]/25 bg-[#22E58A]/[0.07] px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white">Install Physique on your phone</p>
            <p className="truncate text-[11px] text-zinc-400">
              Launch full-screen from your home screen at the gym.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onPromptInstall()}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#22E58A] px-3 py-1.5 text-xs font-semibold text-[#04130B] transition active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            Install
          </button>
        </div>
      )}

      {/* Subtle Local Vault notice when Supabase env vars aren't configured */}
      {storageMode === 'local' && (
        <div className="flex flex-col justify-between gap-2 rounded-2xl border border-white/[0.08] bg-[#111114] px-4 py-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5 text-xs text-zinc-300">
            <Database className="h-4 w-4 shrink-0 text-[#22E58A]" />
            <span>
              <strong className="font-medium text-white">Local Private Vault</strong> active (device IndexedDB).
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="self-start text-xs font-medium text-[#22E58A] transition hover:underline sm:self-auto"
          >
            Supabase settings →
          </button>
        </div>
      )}

      {/* Empty State or Mobile-First Hero & Stats */}
      {analytics.totalPhotos === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.12] bg-[#111114]/70 px-5 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#17171B] text-[#22E58A]">
            <Camera className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-white">
            Start your transformation timeline
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-zinc-400">
            Snap a check-in photo or import past gym photos from your gallery. EXIF capture dates organize automatically.
          </p>
          <button
            type="button"
            onClick={onOpenUpload}
            className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#22E58A] px-5 py-3 text-sm font-semibold text-[#04130B] transition active:scale-[0.98] hover:bg-[#1cd47d]"
          >
            <Camera className="h-4 w-4" />
            Upload Your First Photo
          </button>
        </div>
      ) : (
        <>
          {/* Hero Latest Progress Photo + Key Metrics Split */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,360px)_1fr]">
            {latestPhoto && (
              <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111114]">
                <button
                  type="button"
                  onClick={() => onSelectPhoto(latestPhoto)}
                  className="group relative block aspect-[4/5] max-h-[440px] w-full overflow-hidden bg-[#070709] text-left"
                  aria-label={`Inspect latest progress photo from ${formatCalendarDate(latestPhoto.takenDate)}`}
                >
                  <PhotoThumbnail
                    src={latestPhoto.imageUrl}
                    alt={`Latest physique check-in on ${formatCalendarDate(latestPhoto.takenDate)}`}
                    loading="eager"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                  />

                  <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-3">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
                      <Sparkles className="h-3 w-3 text-[#22E58A]" />
                      Latest Check-In
                    </span>
                    <CategoryBadge category={latestPhoto.category} />
                  </div>

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 pt-12">
                    <div className="flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <p className="tabular-nums text-base font-semibold text-white">
                          {formatCalendarDate(latestPhoto.takenDate, 'medium')}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-zinc-300">
                          {latestPhoto.notes || latestPhoto.originalFilename}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md border border-white/[0.14] bg-black/60 px-2 py-0.5 tabular-nums text-[11px] font-semibold text-[#22E58A]">
                        Day {latestDayNumber}
                      </span>
                    </div>
                  </div>
                </button>

                {analytics.totalPhotos >= 2 && (
                  <div className="grid grid-cols-2 gap-2 border-t border-white/[0.08] p-3">
                    <button
                      type="button"
                      onClick={() => onSelectPhoto(latestPhoto)}
                      className="min-h-[42px] rounded-xl border border-white/[0.1] bg-[#09090B] px-3 py-2 text-xs font-medium text-zinc-200 transition active:scale-[0.98] hover:border-white/[0.2]"
                    >
                      View / Edit
                    </button>
                    <button
                      type="button"
                      onClick={onQuickCompareLatest}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#22E58A]/35 bg-[#22E58A]/10 px-3 py-2 text-xs font-semibold text-[#22E58A] transition active:scale-[0.98] hover:bg-[#22E58A]/20"
                    >
                      <Columns2 className="h-3.5 w-3.5" />
                      Compare Day 1
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Right / Below Column: Compact 2x2 Metrics + Recent Timeline Strip */}
            <div className="flex min-w-0 flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-4">
                  <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
                    <span>Total Photos</span>
                    <Camera className="h-3.5 w-3.5 text-zinc-500" />
                  </div>
                  <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-white">
                    {analytics.totalPhotos}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-zinc-500">
                    {analytics.categoryCounts.Front}F · {analytics.categoryCounts.Back}B · {analytics.categoryCounts.Side}S
                  </p>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-4">
                  <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
                    <span>Duration</span>
                    <Clock className="h-3.5 w-3.5 text-[#22E58A]" />
                  </div>
                  <p className="mt-2 text-lg font-semibold tabular-nums tracking-tight text-white sm:text-xl">
                    {analytics.durationSummary}
                  </p>
                  <p className="mt-1 truncate tabular-nums text-[11px] text-zinc-500">
                    {analytics.totalDays} total {analytics.totalDays === 1 ? 'day' : 'days'}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-4">
                  <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
                    <span>First Photo</span>
                    <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                  </div>
                  <p className="mt-2 text-base font-semibold tabular-nums tracking-tight text-white sm:text-lg">
                    {analytics.firstPhotoDate
                      ? formatCalendarDate(analytics.firstPhotoDate, 'medium')
                      : '—'}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-zinc-500">
                    Baseline start
                  </p>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-4">
                  <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
                    <span>Most Recent</span>
                    <Sparkles className="h-3.5 w-3.5 text-[#22E58A]" />
                  </div>
                  <p className="mt-2 text-base font-semibold tabular-nums tracking-tight text-white sm:text-lg">
                    {analytics.latestPhotoDate
                      ? formatCalendarDate(analytics.latestPhotoDate, 'medium')
                      : '—'}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-zinc-500">
                    {daysSinceLastUpload ?? '—'} · {analytics.frequencyLabel}
                  </p>
                </div>
              </div>

              {/* Recent Timeline Preview (Horizontal snap strip on phone, grid on desktop) */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#111114] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-white sm:text-base">
                      Recent Check-Ins
                    </h2>
                    <p className="text-[11px] text-zinc-400 sm:text-xs">
                      Tap any photo to inspect or edit
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('timeline')}
                    className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[#22E58A] transition hover:underline"
                  >
                    Timeline
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="no-scrollbar mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible sm:pb-0">
                  {recentPhotos.slice(0, 6).map((photo) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => onSelectPhoto(photo)}
                      className="group w-[138px] shrink-0 snap-start overflow-hidden rounded-xl border border-white/[0.08] bg-[#09090B] text-left transition active:scale-[0.98] hover:border-white/[0.2] sm:w-auto"
                    >
                      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#070709]">
                        <PhotoThumbnail
                          src={photo.imageUrl}
                          alt={`Progress check-in on ${formatCalendarDate(photo.takenDate)}`}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                        />
                        <div className="absolute left-2 top-2">
                          <CategoryBadge category={photo.category} />
                        </div>
                      </div>
                      <div className="p-2.5">
                        <p className="tabular-nums text-xs font-medium text-white">
                          {formatCalendarDate(photo.takenDate, 'medium')}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                          {photo.notes || photo.originalFilename}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </div>

          {/* Progress Analytics (Consistency & Cadence only) */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#111114] p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#22E58A]" />
                  <h2 className="text-sm font-semibold text-white sm:text-base">
                    Tracking Consistency
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Real upload cadence across {analytics.totalMonthsSpan}{' '}
                  {analytics.totalMonthsSpan === 1 ? 'month' : 'months'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <div>
                  <span className="text-zinc-500">Avg / mo: </span>
                  <span className="font-semibold tabular-nums text-white">
                    {analytics.averagePhotosPerMonth}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500">Frequency: </span>
                  <span className="font-semibold text-[#22E58A]">
                    {analytics.frequencyLabel}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500">Active: </span>
                  <span className="font-semibold tabular-nums text-white">
                    {analytics.activeMonthsCount} / {analytics.totalMonthsSpan}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-white/[0.06] bg-[#09090B] p-3.5 sm:p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Photos per Month</span>
                <span className="tabular-nums text-zinc-300">
                  {activeHoveredPoint
                    ? `${activeHoveredPoint.fullLabel}: ${activeHoveredPoint.count}`
                    : `${analytics.totalDays} days elapsed`}
                </span>
              </div>

              <div className="mt-3 flex h-24 items-end justify-start gap-2 overflow-x-auto border-b border-white/[0.06] pb-1">
                {analytics.monthlySeries.map((point) => {
                  const heightPercent =
                    point.count === 0
                      ? 8
                      : Math.max(20, Math.round((point.count / maxMonthlyCount) * 100));
                  const isHovered = hoveredMonth === point.yearMonth;

                  return (
                    <div
                      key={point.yearMonth}
                      onMouseEnter={() => setHoveredMonth(point.yearMonth)}
                      onMouseLeave={() => setHoveredMonth(null)}
                      className="flex w-11 shrink-0 flex-col items-center gap-1 sm:w-14"
                    >
                      <span className="tabular-nums text-[10px] text-zinc-500">
                        {point.count > 0 ? point.count : ''}
                      </span>
                      <div className="flex h-14 w-full items-end justify-center">
                        <div
                          style={{ height: `${heightPercent}%` }}
                          className={`w-full max-w-[26px] rounded-t-md transition-all ${
                            point.count === 0
                              ? 'bg-white/[0.05]'
                              : isHovered
                                ? 'bg-[#3bf09b]'
                                : 'bg-[#22E58A]/80'
                          }`}
                        />
                      </div>
                      <span className="whitespace-nowrap tabular-nums text-[10px] text-zinc-500">
                        {point.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
