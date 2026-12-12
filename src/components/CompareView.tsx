import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Link2,
  Link2Off,
  MoveHorizontal,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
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
} from '../utils/date';
import { CategoryBadge } from './CategoryBadge';

interface CompareViewProps {
  photos: ProgressPhoto[];
  initialBeforeId: string | null;
  initialAfterId: string | null;
  onOpenUpload: () => void;
}

type CompareMode = 'side-by-side' | 'slider';

interface PanOffset {
  x: number;
  y: number;
}

export function CompareView({
  photos,
  initialBeforeId,
  initialAfterId,
  onOpenUpload,
}: CompareViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<PhotoCategory | 'All'>('All');
  const [mode, setMode] = useState<CompareMode>('side-by-side');
  const [beforeId, setBeforeId] = useState<string>('');
  const [afterId, setAfterId] = useState<string>('');

  // Zoom & pan state
  const [syncPanZoom, setSyncPanZoom] = useState(true);
  const [zoomA, setZoomA] = useState(1);
  const [zoomB, setZoomB] = useState(1);
  const [panA, setPanA] = useState<PanOffset>({ x: 0, y: 0 });
  const [panB, setPanB] = useState<PanOffset>({ x: 0, y: 0 });

  // Slider wipe percentage (0..100)
  const [sliderPos, setSliderPos] = useState(50);

  const dragPanRef = useRef<{
    target: 'A' | 'B';
    startX: number;
    startY: number;
    originA: PanOffset;
    originB: PanOffset;
  } | null>(null);

  const sliderContainerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingSliderRef = useRef(false);
  const lastInitialPairRef = useRef<string>('');
  const pinchRef = useRef<{
    target: 'A' | 'B';
    initialDistance: number;
    initialZoom: number;
  } | null>(null);

  const selectablePhotos = useMemo(() => {
    if (categoryFilter === 'All') return photos;
    const filtered = photos.filter((p) => p.category === categoryFilter);
    return filtered.length >= 2 ? filtered : photos;
  }, [photos, categoryFilter]);

  const categoryMatchesCount = useMemo(() => {
    if (categoryFilter === 'All') return photos.length;
    return photos.filter((p) => p.category === categoryFilter).length;
  }, [photos, categoryFilter]);

  // Initialize or reconcile selected Before / After IDs
  useEffect(() => {
    if (photos.length < 2) {
      setBeforeId(photos[0]?.id ?? '');
      setAfterId('');
      return;
    }

    const validIds = new Set(selectablePhotos.map((p) => p.id));
    const pairKey = `${initialBeforeId ?? ''}:${initialAfterId ?? ''}`;

    if (
      initialBeforeId &&
      initialAfterId &&
      pairKey !== lastInitialPairRef.current &&
      validIds.has(initialBeforeId) &&
      validIds.has(initialAfterId) &&
      initialBeforeId !== initialAfterId
    ) {
      lastInitialPairRef.current = pairKey;
      setBeforeId(initialBeforeId);
      setAfterId(initialAfterId);
      return;
    }

    setBeforeId((prev) => {
      if (prev && validIds.has(prev)) return prev;
      return selectablePhotos[0].id;
    });

    setAfterId((prev) => {
      if (prev && validIds.has(prev)) return prev;
      return selectablePhotos[selectablePhotos.length - 1].id;
    });
  }, [photos, selectablePhotos, initialBeforeId, initialAfterId]);

  // Ensure beforeId and afterId never stay equal when >= 2 selectable photos exist
  useEffect(() => {
    if (selectablePhotos.length >= 2 && beforeId && beforeId === afterId) {
      const alt = selectablePhotos.find((p) => p.id !== beforeId);
      if (alt) setAfterId(alt.id);
    }
  }, [selectablePhotos, beforeId, afterId]);

  const beforePhoto = useMemo(
    () => photos.find((p) => p.id === beforeId) ?? null,
    [photos, beforeId]
  );
  const afterPhoto = useMemo(
    () => photos.find((p) => p.id === afterId) ?? null,
    [photos, afterId]
  );

  const resetViewport = useCallback(() => {
    setZoomA(1);
    setZoomB(1);
    setPanA({ x: 0, y: 0 });
    setPanB({ x: 0, y: 0 });
  }, []);

  const applyZoom = useCallback(
    (nextZoom: number, target: 'A' | 'B' = 'A') => {
      const clamped = Math.min(4, Math.max(1, Number(nextZoom.toFixed(2))));
      if (syncPanZoom || mode === 'slider') {
        setZoomA(clamped);
        setZoomB(clamped);
        if (clamped === 1) {
          setPanA({ x: 0, y: 0 });
          setPanB({ x: 0, y: 0 });
        }
      } else if (target === 'A') {
        setZoomA(clamped);
        if (clamped === 1) setPanA({ x: 0, y: 0 });
      } else {
        setZoomB(clamped);
        if (clamped === 1) setPanB({ x: 0, y: 0 });
      }
    },
    [syncPanZoom, mode]
  );

  const stepPhoto = (which: 'before' | 'after', delta: -1 | 1) => {
    if (selectablePhotos.length < 2) return;
    const currentId = which === 'before' ? beforeId : afterId;
    const otherId = which === 'before' ? afterId : beforeId;
    const currentIndex = selectablePhotos.findIndex((p) => p.id === currentId);
    if (currentIndex < 0) return;

    let nextIndex = currentIndex + delta;
    while (
      nextIndex >= 0 &&
      nextIndex < selectablePhotos.length &&
      selectablePhotos[nextIndex].id === otherId
    ) {
      nextIndex += delta;
    }

    if (nextIndex >= 0 && nextIndex < selectablePhotos.length) {
      const nextId = selectablePhotos[nextIndex].id;
      if (which === 'before') setBeforeId(nextId);
      else setAfterId(nextId);
    }
  };

  const handleSwap = () => {
    setBeforeId(afterId);
    setAfterId(beforeId);
  };

  const applyFirstVsLatest = () => {
    if (selectablePhotos.length < 2) return;
    setBeforeId(selectablePhotos[0].id);
    setAfterId(selectablePhotos[selectablePhotos.length - 1].id);
  };

  const applyPreviousVsLatest = () => {
    if (selectablePhotos.length < 2) return;
    setBeforeId(selectablePhotos[selectablePhotos.length - 2].id);
    setAfterId(selectablePhotos[selectablePhotos.length - 1].id);
  };

  // Pan handlers for Side-by-Side and Slider zoom
  const startPan = (target: 'A' | 'B', clientX: number, clientY: number) => {
    const activeZoom = target === 'A' ? zoomA : zoomB;
    if (activeZoom <= 1) return;
    dragPanRef.current = {
      target,
      startX: clientX,
      startY: clientY,
      originA: panA,
      originB: panB,
    };
  };

  const movePan = (clientX: number, clientY: number) => {
    const active = dragPanRef.current;
    if (!active) return;
    const dx = clientX - active.startX;
    const dy = clientY - active.startY;
    const clampRange = 360;

    if (syncPanZoom || mode === 'slider') {
      const next = {
        x: Math.max(-clampRange, Math.min(clampRange, active.originA.x + dx)),
        y: Math.max(-clampRange, Math.min(clampRange, active.originA.y + dy)),
      };
      setPanA(next);
      setPanB(next);
    } else if (active.target === 'A') {
      setPanA({
        x: Math.max(-clampRange, Math.min(clampRange, active.originA.x + dx)),
        y: Math.max(-clampRange, Math.min(clampRange, active.originA.y + dy)),
      });
    } else {
      setPanB({
        x: Math.max(-clampRange, Math.min(clampRange, active.originB.x + dx)),
        y: Math.max(-clampRange, Math.min(clampRange, active.originB.y + dy)),
      });
    }
  };

  const endPan = () => {
    dragPanRef.current = null;
  };

  const handleTouchStartZoom = (
    target: 'A' | 'B',
    touches: React.TouchList,
    allowSinglePan = true
  ) => {
    if (touches.length === 2) {
      dragPanRef.current = null;
      const dist = Math.hypot(
        touches[0].clientX - touches[1].clientX,
        touches[0].clientY - touches[1].clientY
      );
      if (dist > 0) {
        const activeZoom =
          syncPanZoom || mode === 'slider' ? zoomA : target === 'A' ? zoomA : zoomB;
        pinchRef.current = {
          target,
          initialDistance: dist,
          initialZoom: activeZoom,
        };
      }
      return;
    }
    if (allowSinglePan && touches.length === 1) {
      startPan(target, touches[0].clientX, touches[0].clientY);
    }
  };

  const handleTouchMoveZoom = (touches: React.TouchList) => {
    if (touches.length === 2 && pinchRef.current) {
      const dist = Math.hypot(
        touches[0].clientX - touches[1].clientX,
        touches[0].clientY - touches[1].clientY
      );
      if (dist > 0) {
        const ratio = dist / pinchRef.current.initialDistance;
        applyZoom(pinchRef.current.initialZoom * ratio, pinchRef.current.target);
      }
      return;
    }
    if (touches.length === 1 && dragPanRef.current) {
      movePan(touches[0].clientX, touches[0].clientY);
    }
  };

  const handleTouchEndZoom = (touches: React.TouchList) => {
    if (touches.length < 2) {
      pinchRef.current = null;
    }
    if (touches.length === 0) {
      endPan();
    }
  };

  // Overlay slider drag helper
  const updateSliderFromClientX = useCallback((clientX: number) => {
    const el = sliderContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSliderPos(Math.max(0, Math.min(100, pct)));
  }, []);

  const daysDifference = useMemo(() => {
    if (!beforePhoto || !afterPhoto) return null;
    return daysBetweenCalendarDates(beforePhoto.takenDate, afterPhoto.takenDate);
  }, [beforePhoto, afterPhoto]);

  if (photos.length < 2) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Compare Photos
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Side-by-side synchronized zoom and interactive before-and-after wipe slider.
          </p>
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.12] bg-[#111114]/70 px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#17171B] text-[#22E58A]">
            <Columns2 className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-white">
            {photos.length === 0
              ? 'Upload at least 2 photos to compare'
              : 'Upload 1 more photo to unlock comparison'}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-zinc-400">
            Once you have two check-ins from different dates, you can compare them side-by-side with synchronized zoom or drag a live overlay slider.
          </p>
          <button
            type="button"
            onClick={onOpenUpload}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#22E58A] px-5 py-2.5 text-sm font-semibold text-[#04130B] transition hover:bg-[#1cd47d]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            Upload Progress Photos
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Compact Header + Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
            Compare Photos
          </h1>
          <p className="mt-0.5 hidden text-sm text-zinc-400 sm:block">
            Visually inspect changes across dates with synchronized zoom or an overlay wipe slider.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-white/[0.1] bg-[#111114] p-1">
          <button
            type="button"
            onClick={() => setMode('side-by-side')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              mode === 'side-by-side'
                ? 'bg-[#22E58A] text-[#04130B] font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            Side by Side
          </button>
          <button
            type="button"
            onClick={() => setMode('slider')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              mode === 'slider'
                ? 'bg-[#22E58A] text-[#04130B] font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Overlay Slider
          </button>
        </div>
      </div>

      {/* Compact Before & After Photo Selectors */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-3 sm:p-4">
        <div className="grid grid-cols-1 items-center gap-2 sm:gap-3 md:grid-cols-[1fr_auto_1fr]">
          {/* Before Selector */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => stepPhoto('before', -1)}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/[0.08] bg-[#09090B] text-zinc-400 transition hover:border-white/[0.18] hover:text-white"
              aria-label="Earlier Before photo"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1">
              <label
                htmlFor="compare-before-select"
                className="sr-only"
              >
                Before
              </label>
              <select
                id="compare-before-select"
                value={beforeId}
                onChange={(e) => setBeforeId(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-white/[0.1] bg-[#09090B] px-2.5 py-1.5 text-xs text-white focus:border-[#22E58A] focus:outline-none sm:px-3 sm:text-sm"
              >
                {selectablePhotos.map((p) => (
                  <option key={p.id} value={p.id} disabled={p.id === afterId}>
                    Before: {formatCalendarDate(p.takenDate, 'medium')} · {p.category}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => stepPhoto('before', 1)}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/[0.08] bg-[#09090B] text-zinc-400 transition hover:border-white/[0.18] hover:text-white"
              aria-label="Later Before photo"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Elapsed Time Pill */}
          <div className="flex items-center justify-center gap-2 py-0.5 text-center md:flex-col md:gap-0.5 md:px-2">
            <span className="rounded-full border border-[#22E58A]/30 bg-[#22E58A]/10 px-3 py-0.5 tabular-nums text-xs font-semibold text-[#22E58A]">
              {daysDifference === null
                ? '—'
                : daysDifference === 0
                  ? 'Same day'
                  : `${Math.abs(daysDifference)} days apart`}
            </span>
            {daysDifference !== null && Math.abs(daysDifference) >= 30 && (
              <span className="tabular-nums text-[11px] text-zinc-500">
                {formatDurationSummary(Math.abs(daysDifference))}
              </span>
            )}
          </div>

          {/* After Selector */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => stepPhoto('after', -1)}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/[0.08] bg-[#09090B] text-zinc-400 transition hover:border-white/[0.18] hover:text-white"
              aria-label="Earlier After photo"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1">
              <label
                htmlFor="compare-after-select"
                className="sr-only"
              >
                After
              </label>
              <select
                id="compare-after-select"
                value={afterId}
                onChange={(e) => setAfterId(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-white/[0.1] bg-[#09090B] px-2.5 py-1.5 text-xs text-white focus:border-[#22E58A] focus:outline-none sm:px-3 sm:text-sm"
              >
                {selectablePhotos.map((p) => (
                  <option key={p.id} value={p.id} disabled={p.id === beforeId}>
                    After: {formatCalendarDate(p.takenDate, 'medium')} · {p.category}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => stepPhoto('after', 1)}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/[0.08] bg-[#09090B] text-zinc-400 transition hover:border-white/[0.18] hover:text-white"
              aria-label="Later After photo"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Synchronized Zoom & Quick Presets Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-white/[0.08] bg-[#111114] px-3.5 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => applyZoom(zoomA - 0.25, 'A')}
            disabled={zoomA <= 1}
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-white/[0.08] bg-[#09090B] text-zinc-300 transition hover:border-white/[0.2] disabled:opacity-40"
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <input
            type="range"
            min={1}
            max={4}
            step={0.1}
            value={zoomA}
            onChange={(e) => applyZoom(Number(e.target.value), 'A')}
            aria-label="Zoom level"
            className="w-20 accent-[#22E58A] sm:w-28"
          />
          <button
            type="button"
            onClick={() => applyZoom(zoomA + 0.25, 'A')}
            disabled={zoomA >= 4}
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-white/[0.08] bg-[#09090B] text-zinc-300 transition hover:border-white/[0.2] disabled:opacity-40"
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <span className="min-w-[40px] tabular-nums text-xs font-medium text-zinc-300">
            {Number(zoomA.toFixed(2))}×
          </span>

          {(zoomA > 1 || zoomB > 1) && (
            <button
              type="button"
              onClick={resetViewport}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/[0.08] bg-[#09090B] px-2.5 py-1 text-xs text-zinc-300 transition hover:border-white/[0.18] hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              Reset View
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {mode === 'side-by-side' && (
            <button
              type="button"
              onClick={() => setSyncPanZoom((prev) => !prev)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                syncPanZoom
                  ? 'border-[#22E58A]/40 bg-[#22E58A]/10 text-[#22E58A]'
                  : 'border-white/[0.08] bg-[#09090B] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {syncPanZoom ? (
                <Link2 className="h-3.5 w-3.5" />
              ) : (
                <Link2Off className="h-3.5 w-3.5" />
              )}
              <span className="sm:hidden">{syncPanZoom ? 'Sync' : 'Unlock'}</span>
              <span className="hidden sm:inline">
                {syncPanZoom ? 'Sync Zoom & Pan: On' : 'Sync Zoom & Pan: Off'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSwap}
            className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-white/[0.08] bg-[#09090B] px-2.5 py-1 text-xs font-medium text-zinc-300 transition hover:border-[#22E58A]/40 hover:text-[#22E58A]"
          >
            <ArrowLeftRight className="h-3 w-3" />
            Swap
          </button>
        </div>
      </div>

      {/* Comparison Stage */}
      {beforePhoto && afterPhoto && (
        mode === 'side-by-side' ? (
          <div className="grid grid-cols-2 gap-2 sm:gap-4">
            {[
              {
                label: 'BEFORE',
                photo: beforePhoto,
                zoom: zoomA,
                pan: panA,
                target: 'A' as const,
                accentClass: 'border-white/[0.12] bg-black/75 text-zinc-200',
              },
              {
                label: 'AFTER',
                photo: afterPhoto,
                zoom: syncPanZoom ? zoomA : zoomB,
                pan: syncPanZoom ? panA : panB,
                target: 'B' as const,
                accentClass: 'border-[#22E58A]/35 bg-[#04130B]/85 text-[#22E58A]',
              },
            ].map((panel) => (
              <div
                key={panel.target}
                className="flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#111114] sm:rounded-2xl"
              >
                <div
                  onDoubleClick={() =>
                    applyZoom(panel.zoom > 1 ? 1 : 2, panel.target)
                  }
                  onPointerDown={(e) => {
                    if (e.pointerType === 'touch' || panel.zoom <= 1) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    startPan(panel.target, e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (e.pointerType === 'touch') return;
                    movePan(e.clientX, e.clientY);
                  }}
                  onPointerUp={endPan}
                  onPointerCancel={endPan}
                  onTouchStart={(e) => handleTouchStartZoom(panel.target, e.touches)}
                  onTouchMove={(e) => handleTouchMoveZoom(e.touches)}
                  onTouchEnd={(e) => handleTouchEndZoom(e.touches)}
                  className={`relative flex h-[280px] items-center justify-center overflow-hidden bg-[#060608] select-none sm:h-[460px] lg:h-[540px] ${
                    panel.zoom > 1 ? 'touch-none cursor-grab active:cursor-grabbing' : 'touch-pan-y cursor-zoom-in'
                  }`}
                >
                  {panel.photo.imageUrl && (
                    <img
                      src={panel.photo.imageUrl}
                      alt={`${panel.label} progress on ${formatCalendarDate(panel.photo.takenDate)}`}
                      draggable={false}
                      style={{
                        transform: `translate(${panel.pan.x}px, ${panel.pan.y}px) scale(${panel.zoom})`,
                      }}
                      className="max-h-full max-w-full object-contain transition-transform duration-75 will-change-transform"
                    />
                  )}

                  <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-1 sm:left-3 sm:top-3 sm:gap-2">
                    <span
                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tracking-wider backdrop-blur sm:px-2 sm:text-[11px] ${panel.accentClass}`}
                    >
                      {panel.label}
                    </span>
                    <span className="hidden sm:inline-flex">
                      <CategoryBadge category={panel.photo.category} />
                    </span>
                  </div>

                  <div className="pointer-events-none absolute bottom-2 left-2 rounded-lg border border-white/[0.1] bg-black/75 px-2 py-1 tabular-nums text-[11px] font-medium text-white backdrop-blur sm:bottom-3 sm:left-3 sm:px-3 sm:py-1.5 sm:text-xs">
                    {formatCalendarDate(panel.photo.takenDate, 'medium')}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] px-2.5 py-2 sm:gap-3 sm:px-4 sm:py-3">
                  <p className="truncate text-[11px] text-zinc-400 sm:text-xs">
                    {panel.photo.notes || panel.photo.originalFilename}
                  </p>
                  <span className="hidden shrink-0 tabular-nums text-[11px] text-zinc-500 sm:inline">
                    {panel.photo.width && panel.photo.height
                      ? `${panel.photo.width}×${panel.photo.height}`
                      : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Interactive Overlay Wipe Slider Mode */
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111114]">
            <div
              ref={sliderContainerRef}
              onPointerDown={(e) => {
                if (e.pointerType === 'touch' && zoomA > 1) return;
                const target = e.target as HTMLElement;
                if (target.closest('[data-slider-handle="true"]')) {
                  isDraggingSliderRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateSliderFromClientX(e.clientX);
                  return;
                }
                if (zoomA > 1) {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  startPan('A', e.clientX, e.clientY);
                } else {
                  isDraggingSliderRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateSliderFromClientX(e.clientX);
                }
              }}
              onPointerMove={(e) => {
                if (isDraggingSliderRef.current) {
                  updateSliderFromClientX(e.clientX);
                } else if (e.pointerType !== 'touch') {
                  movePan(e.clientX, e.clientY);
                }
              }}
              onPointerUp={() => {
                isDraggingSliderRef.current = false;
                endPan();
              }}
              onPointerCancel={() => {
                isDraggingSliderRef.current = false;
                endPan();
              }}
              onTouchStart={(e) => {
                if (e.touches.length === 2) {
                  isDraggingSliderRef.current = false;
                  handleTouchStartZoom('A', e.touches, false);
                } else if (e.touches.length === 1 && zoomA > 1) {
                  const target = e.target as HTMLElement;
                  if (!target.closest('[data-slider-handle="true"]')) {
                    handleTouchStartZoom('A', e.touches, true);
                  }
                }
              }}
              onTouchMove={(e) => {
                if (e.touches.length === 2 || dragPanRef.current) {
                  handleTouchMoveZoom(e.touches);
                }
              }}
              onTouchEnd={(e) => handleTouchEndZoom(e.touches)}
              className="relative flex h-[400px] w-full items-center justify-center overflow-hidden bg-[#060608] select-none touch-none sm:h-[580px]"
            >
              {/* Base Layer: AFTER (Right side) */}
              {afterPhoto.imageUrl && (
                <img
                  src={afterPhoto.imageUrl}
                  alt={`After photo on ${formatCalendarDate(afterPhoto.takenDate)}`}
                  draggable={false}
                  style={{
                    transform: `translate(${panA.x}px, ${panA.y}px) scale(${zoomA})`,
                  }}
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain will-change-transform"
                />
              )}

              {/* Clipped Top Layer: BEFORE (Left side) */}
              {beforePhoto.imageUrl && (
                <div
                  style={{
                    clipPath: `inset(0 ${100 - sliderPos}% 0 0)`,
                  }}
                  className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#060608]"
                >
                  <img
                    src={beforePhoto.imageUrl}
                    alt={`Before photo on ${formatCalendarDate(beforePhoto.takenDate)}`}
                    draggable={false}
                    style={{
                      transform: `translate(${panA.x}px, ${panA.y}px) scale(${zoomA})`,
                    }}
                    className="h-full w-full object-contain will-change-transform"
                  />
                </div>
              )}

              {/* Divider Line & Draggable Handle */}
              <div
                style={{ left: `${sliderPos}%` }}
                data-slider-handle="true"
                className="absolute bottom-0 top-0 z-10 flex w-10 -translate-x-1/2 cursor-ew-resize justify-center"
              >
                <div className="h-full w-0.5 bg-[#22E58A] shadow-[0_0_12px_rgba(34,229,138,0.5)]" />
                <button
                  type="button"
                  data-slider-handle="true"
                  role="slider"
                  aria-label="Before and after comparison slider"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(sliderPos)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      setSliderPos((p) => Math.max(0, p - 2));
                    } else if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      setSliderPos((p) => Math.min(100, p + 2));
                    }
                  }}
                  className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border-2 border-[#22E58A] bg-[#09090B] text-[#22E58A] shadow-xl transition active:scale-95 hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#22E58A]"
                >
                  <MoveHorizontal className="h-5 w-5" />
                </button>
              </div>

              {/* Corner Date Labels */}
              <div className="pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-2 rounded-lg border border-white/[0.12] bg-black/75 px-3 py-1.5 backdrop-blur">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
                  Before
                </span>
                <span className="tabular-nums text-xs font-medium text-white">
                  {formatCalendarDate(beforePhoto.takenDate, 'medium')}
                </span>
              </div>

              <div className="pointer-events-none absolute right-3 top-3 z-20 flex items-center gap-2 rounded-lg border border-[#22E58A]/35 bg-[#04130B]/85 px-3 py-1.5 backdrop-blur">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#22E58A]">
                  After
                </span>
                <span className="tabular-nums text-xs font-medium text-white">
                  {formatCalendarDate(afterPhoto.takenDate, 'medium')}
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-2 border-t border-white/[0.08] px-4 py-3 text-xs text-zinc-400 sm:flex-row sm:items-center">
              <div className="truncate">
                <span className="font-medium text-zinc-200">Before:</span>{' '}
                {beforePhoto.notes || formatCalendarDate(beforePhoto.takenDate)}
              </div>
              <div className="flex items-center gap-2 self-center text-[11px] tabular-nums text-zinc-500">
                <span>Split: {Math.round(sliderPos)}%</span>
              </div>
              <div className="truncate sm:text-right">
                <span className="font-medium text-[#22E58A]">After:</span>{' '}
                {afterPhoto.notes || formatCalendarDate(afterPhoto.takenDate)}
              </div>
            </div>
          </div>
        )
      )}

      {/* Pose Filter & Quick Presets */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#111114] p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
          <span className="mr-1 shrink-0 text-xs font-medium text-zinc-500">Pose:</span>
          {(['All', ...PHOTO_CATEGORIES] as const).map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[36px] shrink-0 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'border-[#22E58A]/45 bg-[#22E58A]/15 text-[#22E58A]'
                    : 'border-white/[0.08] bg-[#09090B] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {cat}
              </button>
            );
          })}
          {categoryFilter !== 'All' && categoryMatchesCount < 2 && (
            <span className="ml-1 shrink-0 text-[11px] text-amber-300">
              &lt;2 {categoryFilter} — showing all
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={applyFirstVsLatest}
            className="min-h-[38px] whitespace-nowrap rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/[0.18] hover:text-white"
          >
            First vs Latest
          </button>
          <button
            type="button"
            onClick={applyPreviousVsLatest}
            className="min-h-[38px] whitespace-nowrap rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/[0.18] hover:text-white"
          >
            Previous vs Latest
          </button>
        </div>
      </div>
    </div>
  );
}
