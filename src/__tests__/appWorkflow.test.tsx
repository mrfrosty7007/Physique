import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AccountInfo,
  CreatePhotoInput,
  ProgressPhoto,
  UpdatePhotoInput,
  UserSettings,
} from '../types/physique';
import { buildTakenAtIso } from '../utils/date';
import { sortPhotosChronologically, type PhysiqueRepository } from '../services/repository';
import { DashboardView } from '../components/DashboardView';
import { TimelineView } from '../components/TimelineView';
import { CompareView } from '../components/CompareView';
import { PhotoDetailModal } from '../components/PhotoDetailModal';
import { SettingsView } from '../components/SettingsView';
import { exportAllPhotosArchive } from '../utils/exportArchive';
import JSZip from 'jszip';

function createMemoryRepository(initialPhotos: ProgressPhoto[] = []): PhysiqueRepository {
  let photos = [...initialPhotos];
  const blobs = new Map<string, Blob>();
  for (const p of photos) {
    blobs.set(p.id, new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: p.mimeType }));
  }
  let settings: UserSettings = { defaultCategory: 'Front' };

  return {
    mode: 'local',
    async listPhotos() {
      return sortPhotosChronologically(photos);
    },
    async uploadPhoto(input: CreatePhotoInput) {
      const id = crypto.randomUUID();
      const photo: ProgressPhoto = {
        id,
        userId: 'local-user',
        storagePath: `local/${id}.png`,
        takenDate: input.takenDate,
        takenAt: buildTakenAtIso(input.takenDate, input.takenTime),
        dateSource: input.dateSource,
        category: input.category,
        notes: input.notes,
        originalFilename: input.file.name,
        mimeType: input.file.type || 'image/png',
        fileSize: input.file.size,
        width: input.width,
        height: input.height,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        imageUrl: `blob:photo-${id}`,
      };
      photos.push(photo);
      blobs.set(id, input.file);
      return photo;
    },
    async updatePhoto(input: UpdatePhotoInput) {
      const idx = photos.findIndex((p) => p.id === input.id);
      if (idx < 0) throw new Error('Not found');
      const updated: ProgressPhoto = {
        ...photos[idx],
        takenDate: input.takenDate,
        dateSource: input.dateSource ?? photos[idx].dateSource,
        category: input.category,
        notes: input.notes,
        updatedAt: new Date().toISOString(),
      };
      photos[idx] = updated;
      return updated;
    },
    async deletePhoto(id: string) {
      photos = photos.filter((p) => p.id !== id);
      blobs.delete(id);
    },
    async deleteAllData() {
      photos = [];
      blobs.clear();
      settings = { defaultCategory: 'Front' };
    },
    async getPhotoBlob(photo: ProgressPhoto) {
      const blob = blobs.get(photo.id);
      if (!blob) throw new Error('Missing blob');
      return blob;
    },
    async getSettings() {
      return settings;
    },
    async updateSettings(next: UserSettings) {
      settings = next;
      return settings;
    },
    async getAccountInfo(): Promise<AccountInfo> {
      return {
        mode: 'local',
        storageLabel: 'On-Device IndexedDB Vault',
        userId: 'local-user',
        isPersistentStorageGranted: true,
        usageBytes: 50000,
        quotaBytes: 100000000,
      };
    },
  };
}

const SAMPLE_PHOTOS: ProgressPhoto[] = [
  {
    id: 'p-1',
    userId: 'u1',
    storagePath: 'u1/p-1.jpg',
    takenDate: '2026-09-12',
    takenAt: '2026-09-12T08:30:00Z',
    dateSource: 'exif',
    category: 'Front',
    notes: 'Day 1 fasted baseline',
    originalFilename: 'sep.jpg',
    mimeType: 'image/jpeg',
    fileSize: 36000,
    width: 600,
    height: 800,
    createdAt: '2026-09-12T08:30:00Z',
    updatedAt: '2026-09-12T08:30:00Z',
    imageUrl: 'blob:sep',
  },
  {
    id: 'p-2',
    userId: 'u1',
    storagePath: 'u1/p-2.png',
    takenDate: '2026-12-12',
    takenAt: '2026-12-12T12:00:00Z',
    dateSource: 'manual',
    category: 'Back',
    notes: '3 months lean bulk check-in',
    originalFilename: 'dec.png',
    mimeType: 'image/png',
    fileSize: 14000,
    width: 600,
    height: 800,
    createdAt: '2026-12-12T12:00:00Z',
    updatedAt: '2026-12-12T12:00:00Z',
    imageUrl: 'blob:dec',
  },
];

describe('Physique core feature workflows', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:archive-zip');
    URL.revokeObjectURL = vi.fn();
  });

  it('renders Dashboard metrics and latest preview cleanly', () => {
    render(
      <DashboardView
        photos={SAMPLE_PHOTOS}
        onOpenUpload={vi.fn()}
        onNavigate={vi.fn()}
        onSelectPhoto={vi.fn()}
        onQuickCompareLatest={vi.fn()}
      />
    );

    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getAllByText('Sep 12, 2026').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Dec 12, 2026').length).toBeGreaterThan(0);
    expect(screen.getByText('3 mos, 1 day')).toBeInTheDocument();
    expect(screen.getByText(/91 total days/i)).toBeInTheDocument();
  });

  it('displays Timeline chronologically (oldest to newest), filters, and confirms deletion', async () => {
    const onDeletePhoto = vi.fn(async () => {});
    render(
      <TimelineView
        photos={SAMPLE_PHOTOS}
        onOpenUpload={vi.fn()}
        onSelectPhoto={vi.fn()}
        onDeletePhoto={onDeletePhoto}
        onComparePhoto={vi.fn()}
      />
    );

    const headings = screen.getAllByRole('heading', { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual([
      'September 2026',
      'December 2026',
    ]);

    // Filter to Back only
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByText('September 2026')).not.toBeInTheDocument();
    expect(screen.getByText('December 2026')).toBeInTheDocument();

    // Delete prompts confirmation before deleting
    fireEvent.click(screen.getByRole('button', { name: 'Delete photo' }));
    expect(screen.getByText(/Delete progress photo\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Photo' }));
    await waitFor(() => expect(onDeletePhoto).toHaveBeenCalledWith('p-2'));
  });

  it('edits photo date and notes inside PhotoDetailModal', async () => {
    const onSaveEdit = vi.fn(async () => {});
    render(
      <PhotoDetailModal
        photo={SAMPLE_PHOTOS[1]}
        allPhotos={SAMPLE_PHOTOS}
        firstPhotoDate="2026-09-12"
        onClose={vi.fn()}
        onSelectPhoto={vi.fn()}
        onSaveEdit={onSaveEdit}
        onDelete={vi.fn(async () => {})}
        onComparePhoto={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Edit Details/i }));
    fireEvent.change(screen.getByLabelText(/Date Taken/i), {
      target: { value: '2026-12-10' },
    });
    fireEvent.change(screen.getByLabelText(/Notes/i), {
      target: { value: 'Updated gym lighting note' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() =>
      expect(onSaveEdit).toHaveBeenCalledWith({
        id: 'p-2',
        takenDate: '2026-12-10',
        dateSource: 'manual',
        category: 'Back',
        notes: 'Updated gym lighting note',
      })
    );
  });

  it('supports touch swipe navigation between photos in PhotoDetailModal', () => {
    const onSelectPhoto = vi.fn();
    render(
      <PhotoDetailModal
        photo={SAMPLE_PHOTOS[1]}
        allPhotos={SAMPLE_PHOTOS}
        firstPhotoDate="2026-09-12"
        onClose={vi.fn()}
        onSelectPhoto={onSelectPhoto}
        onSaveEdit={vi.fn(async () => {})}
        onDelete={vi.fn(async () => {})}
        onComparePhoto={vi.fn()}
      />
    );

    const img = screen.getByAltText(/Physique progress on Dec 12, 2026/i);
    const viewer = img.parentElement!;
    fireEvent.touchStart(viewer, { touches: [{ clientX: 80, clientY: 200 }] });
    fireEvent.touchEnd(viewer, { changedTouches: [{ clientX: 200, clientY: 205 }] });

    expect(onSelectPhoto).toHaveBeenCalledWith(SAMPLE_PHOTOS[0]);
  });

  it('supports Side-by-Side sync zoom and Overlay Slider comparison', () => {
    render(
      <CompareView
        photos={SAMPLE_PHOTOS}
        initialBeforeId={null}
        initialAfterId={null}
        onOpenUpload={vi.fn()}
      />
    );

    expect(screen.getByText('91 days apart')).toBeInTheDocument();
    expect(screen.getByText('1×')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(screen.getByText('1.25×')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Overlay Slider/i }));
    const slider = screen.getByRole('slider', {
      name: /Before and after comparison slider/i,
    });
    expect(slider).toHaveAttribute('aria-valuenow', '50');

    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(slider).toHaveAttribute('aria-valuenow', '52');
  });

  it('exports original photos + manifest into a valid ZIP archive and handles Settings actions', async () => {
    const repo = createMemoryRepository(SAMPLE_PHOTOS);
    const result = await exportAllPhotosArchive(SAMPLE_PHOTOS, repo);
    expect(result.count).toBe(2);
    expect(result.filename).toMatch(/^physique-export-.*\.zip$/);

    // Also verify JSZip produced valid manifest structure by reading mocked Blob arg
    const zipArg = (URL.createObjectURL as ReturnType<typeof vi.fn>).mock.calls[0][0] as Blob;
    const loadedZip = await JSZip.loadAsync(await zipArg.arrayBuffer());
    const manifestRaw = await loadedZip.file('manifest.json')?.async('string');
    expect(manifestRaw).toBeTruthy();
    const manifest = JSON.parse(manifestRaw!);
    expect(manifest.totalPhotos).toBe(2);
    expect(Object.keys(loadedZip.files)).toContain('photos/2026-09-12_Front_p-1.jpg');
    expect(Object.keys(loadedZip.files)).toContain('photos/2026-12-12_Back_p-2.png');
    expect(await loadedZip.file('photos/2026-09-12_Front_p-1.jpg')!.async('uint8array'))
      .toEqual(new Uint8Array([0x89, 0x50, 0x4e, 0x47]));

    // Verify Settings default category and typed DELETE confirmation
    const onUpdateSettings = vi.fn(async () => {});
    const onDeleteAllData = vi.fn(async () => {});
    render(
      <SettingsView
        photos={SAMPLE_PHOTOS}
        settings={{ defaultCategory: 'Front' }}
        accountInfo={{
          mode: 'local',
          storageLabel: 'On-Device IndexedDB Vault',
          userId: 'local-user',
          isPersistentStorageGranted: true,
          usageBytes: 50000,
          quotaBytes: 100000000,
        }}
        repository={repo}
        onUpdateSettings={onUpdateSettings}
        onDeletePhoto={vi.fn(async () => {})}
        onDeleteAllData={onDeleteAllData}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Side' }));
    await waitFor(() =>
      expect(onUpdateSettings).toHaveBeenCalledWith({ defaultCategory: 'Side' })
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete All Data' }));
    const eraseBtn = screen.getByRole('button', { name: 'Erase Everything' });
    expect(eraseBtn).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText('DELETE'), {
      target: { value: 'DELETE' },
    });
    expect(eraseBtn).not.toBeDisabled();
    fireEvent.click(eraseBtn);
    await waitFor(() => expect(onDeleteAllData).toHaveBeenCalledTimes(1));
  });

  it('keeps same-date photos with colliding short ID prefixes as separate ZIP entries', async () => {
    const collidingPhotos = [
      { ...SAMPLE_PHOTOS[0], id: '12345678-first', takenDate: '2026-09-12', category: 'Front' as const },
      { ...SAMPLE_PHOTOS[0], id: '12345678-second', takenDate: '2026-09-12', category: 'Front' as const },
    ];
    const repo = createMemoryRepository(collidingPhotos);
    await exportAllPhotosArchive(collidingPhotos, repo);
    const zipArg = (URL.createObjectURL as ReturnType<typeof vi.fn>).mock.calls.at(-1)![0] as Blob;
    const loadedZip = await JSZip.loadAsync(await zipArg.arrayBuffer());
    expect(loadedZip.file('photos/2026-09-12_Front_12345678-first.jpg')).not.toBeNull();
    expect(loadedZip.file('photos/2026-09-12_Front_12345678-second.jpg')).not.toBeNull();
    const manifest = JSON.parse(await loadedZip.file('manifest.json')!.async('string'));
    expect(manifest.photos).toHaveLength(2);
  });

  it('streams ZIP chunks to a save-file handle when the browser supports it', async () => {
    const chunks: Uint8Array[] = [];
    const createWritable = vi.fn(async () => ({
      write: vi.fn(async (chunk: Uint8Array) => { chunks.push(chunk); }),
      close: vi.fn(async () => {}),
      abort: vi.fn(async () => {}),
    }));
    const picker = vi.fn(async () => ({ createWritable }));
    Object.defineProperty(window, 'showSaveFilePicker', {
      value: picker,
      configurable: true,
    });
    try {
      const repo = createMemoryRepository(SAMPLE_PHOTOS);
      const result = await exportAllPhotosArchive(SAMPLE_PHOTOS, repo);
      expect(result.count).toBe(2);
      expect(picker).toHaveBeenCalledTimes(1);
      expect(createWritable).toHaveBeenCalledTimes(1);
      const archive = new Blob(chunks as BlobPart[]);
      const loadedZip = await JSZip.loadAsync(await archive.arrayBuffer());
      expect(await loadedZip.file('photos/2026-09-12_Front_p-1.jpg')!.async('uint8array'))
        .toEqual(new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
    } finally {
      delete (window as Window & { showSaveFilePicker?: unknown }).showSaveFilePicker;
    }
  });
});
