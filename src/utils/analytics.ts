import {
  PHOTO_CATEGORIES,
  type PhotoCategory,
  type ProgressPhoto,
} from '../types/physique';
import {
  daysBetweenCalendarDates,
  formatDurationSummary,
  formatYearMonth,
  getYearMonthKey,
} from './date';

export interface MonthlyProgressPoint {
  yearMonth: string; // YYYY-MM
  label: string; // e.g. "Mar 2026"
  fullLabel: string; // e.g. "March 2026"
  count: number;
  categories: Record<PhotoCategory, number>;
}

export interface ConsistencyMetrics {
  totalPhotos: number;
  firstPhotoDate: string | null;
  latestPhotoDate: string | null;
  totalDays: number;
  durationSummary: string;
  activeCheckInDays: number;
  averagePhotosPerMonth: number;
  averageDaysBetweenCheckIns: number | null;
  frequencyLabel: string;
  activeMonthsCount: number;
  totalMonthsSpan: number;
  monthlySeries: MonthlyProgressPoint[];
  categoryCounts: Record<PhotoCategory, number>;
  totalStorageBytes: number;
}

const SHORT_MONTH_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
});

function formatShortMonth(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  return SHORT_MONTH_FORMATTER.format(new Date(Date.UTC(y, m - 1, 1)));
}

function emptyCategoryMap(): Record<PhotoCategory, number> {
  return {
    Front: 0,
    Back: 0,
    Side: 0,
    Other: 0,
  };
}

function enumerateMonths(startYm: string, endYm: string): string[] {
  const [sy, sm] = startYm.split('-').map(Number);
  const [ey, em] = endYm.split('-').map(Number);
  const months: string[] = [];

  let y = sy;
  let m = sm;
  // Cap at 240 months (20 years) as a guard against extreme malformed dates
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 240) {
    months.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return months;
}

export function computeProgressAnalytics(photos: ProgressPhoto[]): ConsistencyMetrics {
  const categoryCounts = emptyCategoryMap();
  if (photos.length === 0) {
    return {
      totalPhotos: 0,
      firstPhotoDate: null,
      latestPhotoDate: null,
      totalDays: 0,
      durationSummary: '0 days',
      activeCheckInDays: 0,
      averagePhotosPerMonth: 0,
      averageDaysBetweenCheckIns: null,
      frequencyLabel: 'No uploads yet',
      activeMonthsCount: 0,
      totalMonthsSpan: 0,
      monthlySeries: [],
      categoryCounts,
      totalStorageBytes: 0,
    };
  }

  const sorted = [...photos].sort((a, b) => a.takenDate.localeCompare(b.takenDate));
  const firstPhotoDate = sorted[0].takenDate;
  const latestPhotoDate = sorted[sorted.length - 1].takenDate;
  const totalDays = Math.max(0, daysBetweenCalendarDates(firstPhotoDate, latestPhotoDate));
  const durationSummary =
    totalDays === 0 ? 'Day 1' : formatDurationSummary(totalDays);

  const uniqueDates = new Set<string>();
  const monthlyBuckets = new Map<string, MonthlyProgressPoint>();
  let totalStorageBytes = 0;

  for (const photo of sorted) {
    uniqueDates.add(photo.takenDate);
    totalStorageBytes += photo.fileSize;
    if (PHOTO_CATEGORIES.includes(photo.category)) {
      categoryCounts[photo.category] += 1;
    }

    const ym = getYearMonthKey(photo.takenDate);
    let bucket = monthlyBuckets.get(ym);
    if (!bucket) {
      bucket = {
        yearMonth: ym,
        label: formatShortMonth(ym),
        fullLabel: formatYearMonth(ym),
        count: 0,
        categories: emptyCategoryMap(),
      };
      monthlyBuckets.set(ym, bucket);
    }
    bucket.count += 1;
    bucket.categories[photo.category] += 1;
  }

  const allMonths = enumerateMonths(
    getYearMonthKey(firstPhotoDate),
    getYearMonthKey(latestPhotoDate)
  );

  const monthlySeries = allMonths.map((ym) => {
    const existing = monthlyBuckets.get(ym);
    if (existing) return existing;
    return {
      yearMonth: ym,
      label: formatShortMonth(ym),
      fullLabel: formatYearMonth(ym),
      count: 0,
      categories: emptyCategoryMap(),
    };
  });

  const totalMonthsSpan = Math.max(1, monthlySeries.length);
  const activeMonthsCount = monthlyBuckets.size;
  const activeCheckInDays = uniqueDates.size;
  const averagePhotosPerMonth = Number((sorted.length / totalMonthsSpan).toFixed(1));

  const averageDaysBetweenCheckIns =
    activeCheckInDays > 1 ? Math.round((totalDays / (activeCheckInDays - 1)) * 10) / 10 : null;

  let frequencyLabel = 'Single session';
  if (averageDaysBetweenCheckIns !== null) {
    if (averageDaysBetweenCheckIns <= 1.5) {
      frequencyLabel = 'Daily';
    } else if (averageDaysBetweenCheckIns <= 4) {
      frequencyLabel = `Every ${averageDaysBetweenCheckIns} days`;
    } else if (averageDaysBetweenCheckIns <= 9) {
      frequencyLabel = '~Weekly';
    } else if (averageDaysBetweenCheckIns <= 18) {
      frequencyLabel = '~Biweekly';
    } else if (averageDaysBetweenCheckIns <= 35) {
      frequencyLabel = '~Monthly';
    } else {
      frequencyLabel = `Every ${Math.round(averageDaysBetweenCheckIns)} days`;
    }
  }

  return {
    totalPhotos: sorted.length,
    firstPhotoDate,
    latestPhotoDate,
    totalDays,
    durationSummary,
    activeCheckInDays,
    averagePhotosPerMonth,
    averageDaysBetweenCheckIns,
    frequencyLabel,
    activeMonthsCount,
    totalMonthsSpan,
    monthlySeries,
    categoryCounts,
    totalStorageBytes,
  };
}
