import { describe, expect, it } from 'vitest';
import {
  daysBetweenCalendarDates,
  formatCalendarDate,
  formatDurationSummary,
  formatYearMonth,
} from '../date';

describe('calendar date utilities', () => {
  it('formats calendar dates without local timezone shift', () => {
    expect(formatCalendarDate('2026-03-01', 'medium')).toBe('Mar 1, 2026');
    expect(formatYearMonth('2026-01')).toBe('January 2026');
  });

  it('computes exact days between calendar dates', () => {
    expect(daysBetweenCalendarDates('2026-01-01', '2026-04-01')).toBe(90);
    expect(daysBetweenCalendarDates('2026-03-15', '2026-03-15')).toBe(0);
  });

  it('formats duration summaries clearly', () => {
    expect(formatDurationSummary(1)).toBe('1 day');
    expect(formatDurationSummary(18)).toBe('18 days');
    expect(formatDurationSummary(92)).toBe('3 mos, 2 days');
    expect(formatDurationSummary(425)).toBe('1 yr, 2 mos');
  });
});
