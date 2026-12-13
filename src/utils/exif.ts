import exifr from 'exifr';
import { isValidCalendarDate, todayLocalCalendarDate } from './date';

export interface ExifDateExtraction {
  status: 'found' | 'missing' | 'invalid';
  takenDate: string | null; // YYYY-MM-DD
  takenTime: string | null; // HH:MM:SS
  sourceTag: string | null;
  label: string | null;
}

const MIN_PLAUSIBLE_YEAR = 1990;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseExifDateCandidate(
  value: unknown
): { date: string; time: string | null } | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getFullYear();
    const month = value.getMonth() + 1;
    const day = value.getDate();
    const date = `${year}-${pad2(month)}-${pad2(day)}`;
    if (!isValidCalendarDate(date) || year < MIN_PLAUSIBLE_YEAR) {
      return null;
    }
    const time = `${pad2(value.getHours())}:${pad2(value.getMinutes())}:${pad2(value.getSeconds())}`;
    return { date, time };
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    // Matches EXIF format "YYYY:MM:DD HH:MM:SS" or ISO "YYYY-MM-DDTHH:MM:SS"
    const match = trimmed.match(
      /^(\d{4})[:-](\d{2})[:-](\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?$/
    );
    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = `${year}-${pad2(month)}-${pad2(day)}`;
    if (!isValidCalendarDate(date) || year < MIN_PLAUSIBLE_YEAR) {
      return null;
    }
    const time =
      match[4] && match[5]
        ? `${pad2(Number(match[4]))}:${pad2(Number(match[5]))}:${pad2(Number(match[6] ?? 0))}`
        : null;
    if (time) {
      const [hour, minute, second] = time.split(':').map(Number);
      if (hour > 23 || minute > 59 || second > 59) return null;
    }
    return { date, time };
  }

  return null;
}

function isFutureDate(dateStr: string): boolean {
  // Allow 1 day ahead only to tolerate timezone edge cases on fresh camera captures
  const [y, m, d] = dateStr.split('-').map(Number);
  const candidateUtc = Date.UTC(y, m - 1, d);
  const todayStr = todayLocalCalendarDate();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const maxAllowedUtc = Date.UTC(ty, tm - 1, td + 1);
  return candidateUtc > maxAllowedUtc;
}

/**
 * Extracts original capture date from image EXIF metadata without altering the image.
 * Strictly returns status='missing' if no usable capture metadata exists — never assumes today's date.
 */
export async function extractPhotoExifDate(file: File): Promise<ExifDateExtraction> {
  try {
    const parsed = await exifr.parse(file, {
      pick: ['DateTimeOriginal', 'DateTimeDigitized', 'CreateDate'],
      tiff: true,
      exif: true,
      // Keep EXIF timestamps as raw strings so invalid clock values cannot be
      // silently normalized by JavaScript Date parsing.
      reviveValues: false,
      xmp: false,
      icc: false,
      iptc: false,
    });

    if (!parsed || typeof parsed !== 'object') {
      return {
        status: 'missing',
        takenDate: null,
        takenTime: null,
        sourceTag: null,
        label: null,
      };
    }

    const candidates: Array<[string, unknown]> = [
      ['DateTimeOriginal', parsed.DateTimeOriginal],
      ['DateTimeDigitized', parsed.DateTimeDigitized],
      ['CreateDate', parsed.CreateDate],
    ];

    let sawInvalidCandidate = false;

    for (const [tag, raw] of candidates) {
      if (raw == null) continue;
      const parsedCandidate = parseExifDateCandidate(raw);
      if (!parsedCandidate || isFutureDate(parsedCandidate.date)) {
        sawInvalidCandidate = true;
        continue;
      }

      return {
        status: 'found',
        takenDate: parsedCandidate.date,
        takenTime: parsedCandidate.time,
        sourceTag: tag,
        label: `EXIF ${tag}`,
      };
    }

    return {
      status: sawInvalidCandidate ? 'invalid' : 'missing',
      takenDate: null,
      takenTime: null,
      sourceTag: null,
      label: null,
    };
  } catch {
    return {
      status: 'missing',
      takenDate: null,
      takenTime: null,
      sourceTag: null,
      label: null,
    };
  }
}
