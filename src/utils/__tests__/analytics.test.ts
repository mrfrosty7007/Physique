import { describe, expect, it } from 'vitest';
import type { ProgressPhoto } from '../../types/physique';
import { computeProgressAnalytics } from '../analytics';

function makePhoto(overrides: Partial<ProgressPhoto>): ProgressPhoto {
  return {
    id: crypto.randomUUID(),
    userId: 'user-1',
    storagePath: 'user-1/photo.jpg',
    takenDate: '2026-01-10',
    takenAt: '2026-01-10T12:00:00Z',
    dateSource: 'manual',
    category: 'Front',
    notes: '',
    originalFilename: 'photo.jpg',
    mimeType: 'image/jpeg',
    fileSize: 1024 * 500,
    width: 1080,
    height: 1440,
    createdAt: '2026-01-10T12:00:00Z',
    updatedAt: '2026-01-10T12:00:00Z',
    ...overrides,
  };
}

describe('computeProgressAnalytics', () => {
  it('returns empty metrics when no photos exist', () => {
    const metrics = computeProgressAnalytics([]);
    expect(metrics.totalPhotos).toBe(0);
    expect(metrics.firstPhotoDate).toBeNull();
    expect(metrics.latestPhotoDate).toBeNull();
    expect(metrics.totalDays).toBe(0);
    expect(metrics.monthlySeries).toEqual([]);
  });

  it('fills intermediate months and computes honest cadence metrics', () => {
    const photos = [
      makePhoto({ takenDate: '2026-01-05', category: 'Front', fileSize: 1000 }),
      makePhoto({ takenDate: '2026-01-20', category: 'Back', fileSize: 2000 }),
      makePhoto({ takenDate: '2026-03-06', category: 'Front', fileSize: 3000 }),
    ];

    const metrics = computeProgressAnalytics(photos);
    expect(metrics.totalPhotos).toBe(3);
    expect(metrics.firstPhotoDate).toBe('2026-01-05');
    expect(metrics.latestPhotoDate).toBe('2026-03-06');
    expect(metrics.totalDays).toBe(60);
    expect(metrics.activeCheckInDays).toBe(3);
    expect(metrics.activeMonthsCount).toBe(2);
    expect(metrics.totalMonthsSpan).toBe(3);
    expect(metrics.averagePhotosPerMonth).toBe(1);
    expect(metrics.averageDaysBetweenCheckIns).toBe(30);
    expect(metrics.frequencyLabel).toBe('~Monthly');
    expect(metrics.totalStorageBytes).toBe(6000);
    expect(metrics.monthlySeries.map((m) => [m.yearMonth, m.count])).toEqual([
      ['2026-01', 2],
      ['2026-02', 0],
      ['2026-03', 1],
    ]);
  });
});
