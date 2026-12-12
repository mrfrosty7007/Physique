const MONTH_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const MEDIUM_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const LONG_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

export function calendarDateToUtcMs(dateStr: string): number {
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  return Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr));
}

export function formatCalendarDate(
  dateStr: string,
  style: 'short' | 'medium' | 'long' = 'medium'
): string {
  if (!isValidCalendarDate(dateStr)) {
    return dateStr;
  }
  const utcDate = new Date(calendarDateToUtcMs(dateStr));
  if (style === 'short') return SHORT_DATE_FORMATTER.format(utcDate);
  if (style === 'long') return LONG_DATE_FORMATTER.format(utcDate);
  return MEDIUM_DATE_FORMATTER.format(utcDate);
}

export function formatYearMonth(yearMonth: string): string {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
    return yearMonth;
  }
  const [yearStr, monthStr] = yearMonth.split('-');
  const utcDate = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, 1));
  return MONTH_FORMATTER.format(utcDate);
}

export function getYearMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function getYearKey(dateStr: string): string {
  return dateStr.slice(0, 4);
}

export function daysBetweenCalendarDates(startDate: string, endDate: string): number {
  if (!isValidCalendarDate(startDate) || !isValidCalendarDate(endDate)) {
    return 0;
  }
  const diffMs = calendarDateToUtcMs(endDate) - calendarDateToUtcMs(startDate);
  return Math.round(diffMs / 86_400_000);
}

export function formatDurationSummary(totalDays: number): string {
  const absDays = Math.max(0, Math.round(totalDays));
  if (absDays === 0) return 'Same day';
  if (absDays === 1) return '1 day';
  if (absDays < 30) return `${absDays} days`;

  const years = Math.floor(absDays / 365);
  const remainingAfterYears = absDays % 365;
  const months = Math.floor(remainingAfterYears / 30);
  const days = remainingAfterYears % 30;

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'yr' : 'yrs'}`);
  if (months > 0) parts.push(`${months} ${months === 1 ? 'mo' : 'mos'}`);
  if (years === 0 && days > 0) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);

  return parts.join(', ');
}

export function formatElapsedBetween(dateA: string, dateB: string): string {
  const days = daysBetweenCalendarDates(dateA, dateB);
  if (days === 0) return 'Same day';
  const abs = Math.abs(days);
  const label = abs < 7 ? `${abs}d` : abs < 60 ? `${Math.round(abs / 7)}w (${abs}d)` : formatDurationSummary(abs);
  return days > 0 ? `+${label} later` : `${label} earlier`;
}

export function todayLocalCalendarDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildTakenAtIso(takenDate: string, takenTime?: string | null): string {
  const cleanTime =
    takenTime && /^\d{2}:\d{2}(:\d{2})?$/.test(takenTime)
      ? takenTime.length === 5
        ? `${takenTime}:00`
        : takenTime
      : '12:00:00';
  return `${takenDate}T${cleanTime}Z`;
}

export function extractTimeFromIso(isoTimestamp: string): string | null {
  const match = isoTimestamp.match(/[T\s](\d{2}:\d{2}:\d{2})/);
  return match ? match[1] : null;
}

export function isFutureCalendarDate(dateStr: string, toleranceDays = 0): boolean {
  if (!isValidCalendarDate(dateStr)) return false;
  const [ty, tm, td] = todayLocalCalendarDate().split('-').map(Number);
  const maxAllowedUtc = Date.UTC(ty, tm - 1, td + toleranceDays);
  return calendarDateToUtcMs(dateStr) > maxAllowedUtc;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
