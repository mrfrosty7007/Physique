import JSZip from 'jszip';
import type { PhysiqueRepository } from '../services/repository';
import type { ProgressPhoto } from '../types/physique';
import { getExtensionForMime } from './validation';

export interface ExportProgress {
  completed: number;
  total: number;
  currentFilename: string;
}

interface ArchiveWritable {
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
  abort?(reason?: unknown): Promise<void>;
}

interface ArchiveFileHandle {
  createWritable(): Promise<ArchiveWritable>;
}

type SavePickerWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: Array<{ description: string; accept: Record<string, string[]> }>;
  }) => Promise<ArchiveFileHandle>;
};

const MAX_IN_MEMORY_ARCHIVE_BYTES = 128 * 1024 * 1024;

function streamZipToWritable(
  zip: JSZip,
  writable: ArchiveWritable,
  photos: ProgressPhoto[],
  onProgress?: (progress: ExportProgress) => void
): Promise<void> {
  const stream = zip.generateInternalStream({ type: 'uint8array', streamFiles: true });
  return new Promise((resolve, reject) => {
    let writes = Promise.resolve();
    let settled = false;
    stream
      .on('data', (chunk: Uint8Array, metadata: { percent: number }) => {
        stream.pause();
        writes = writes.then(() => writable.write(chunk));
        writes.then(
          () => {
            onProgress?.({
              completed: photos.length,
              total: photos.length,
              currentFilename: `Writing ZIP (${Math.round(metadata.percent)}%)`,
            });
            stream.resume();
          },
          (error) => {
            if (!settled) {
              settled = true;
              reject(error);
            }
          }
        );
      })
      .on('error', (error: Error) => {
        if (!settled) {
          settled = true;
          reject(error);
        }
      })
      .on('end', () => {
        void writes.then(() => {
          if (!settled) {
            settled = true;
            resolve();
          }
        }, (error) => {
          if (!settled) {
            settled = true;
            reject(error);
          }
        });
      });
    stream.resume();
  });
}

export async function exportAllPhotosArchive(
  photos: ProgressPhoto[],
  repository: PhysiqueRepository,
  onProgress?: (progress: ExportProgress) => void
): Promise<{ filename: string; count: number }> {
  if (photos.length === 0) {
    throw new Error('There are no progress photos to export.');
  }

  const exportDate = new Date().toISOString().slice(0, 10);
  const downloadFilename = `physique-export-${exportDate}.zip`;
  // Invoke the save picker during the click gesture, before any async file reads.
  const picker = (window as SavePickerWindow).showSaveFilePicker;
  let saveHandlePromise: Promise<{ handle?: ArchiveFileHandle; error?: unknown }> | null = null;
  if (picker) {
    saveHandlePromise = picker.call(window, {
      suggestedName: downloadFilename,
      types: [{ description: 'ZIP archive', accept: { 'application/zip': ['.zip'] } }],
    }).then(
      (handle) => ({ handle }),
      (error: unknown) => ({ error })
    );
  } else {
    const estimatedBytes = photos.reduce((total, photo) => total + photo.fileSize, 0);
    if (estimatedBytes > MAX_IN_MEMORY_ARCHIVE_BYTES) {
      throw new Error(
        'This browser cannot stream a ZIP this large directly to disk. Open Settings in a browser that supports saving files directly, or export a smaller collection.'
      );
    }
  }

  const zip = new JSZip();
  const photosFolder = zip.folder('photos');
  if (!photosFolder) {
    throw new Error('Could not initialize ZIP archive folder.');
  }

  const manifestEntries: Array<Record<string, unknown>> = [];

  for (let i = 0; i < photos.length; i += 1) {
    const photo = photos[i];
    onProgress?.({
      completed: i,
      total: photos.length,
      currentFilename: photo.originalFilename,
    });

    const blob = await repository.getPhotoBlob(photo);
    const ext = getExtensionForMime(photo.mimeType, photo.originalFilename);
    const archiveFilename = `${photo.takenDate}_${photo.category}_${photo.id}.${ext}`;

    // Use STORE compression so original image binary files are packaged losslessly and rapidly
    photosFolder.file(archiveFilename, blob, { compression: 'STORE' });

    manifestEntries.push({
      id: photo.id,
      archivePath: `photos/${archiveFilename}`,
      takenDate: photo.takenDate,
      takenAt: photo.takenAt,
      dateSource: photo.dateSource,
      category: photo.category,
      notes: photo.notes,
      originalFilename: photo.originalFilename,
      mimeType: photo.mimeType,
      fileSize: photo.fileSize,
      width: photo.width,
      height: photo.height,
      createdAt: photo.createdAt,
      updatedAt: photo.updatedAt,
      contentHash: photo.contentHash ?? null,
    });
  }

  onProgress?.({
    completed: photos.length,
    total: photos.length,
    currentFilename: 'manifest.json',
  });

  zip.file(
    'manifest.json',
    JSON.stringify(
      {
        app: 'Physique – Gym Progress Tracker',
        exportedAt: new Date().toISOString(),
        totalPhotos: photos.length,
        photos: manifestEntries,
      },
      null,
      2
    )
  );

  // Stream each source entry into the archive to avoid materializing each
  // complete photo payload as a second in-memory byte array.
  if (saveHandlePromise) {
    const pickerResult = await saveHandlePromise;
    if (pickerResult.error) throw pickerResult.error;
    const handle = pickerResult.handle!;
    const writable = await handle.createWritable();
    try {
      await streamZipToWritable(zip, writable, photos, onProgress);
      await writable.close();
    } catch (error) {
      await writable.abort?.(error).catch(() => undefined);
      throw error;
    }
  } else {
    const archiveBlob = await zip.generateAsync(
      { type: 'blob', streamFiles: true },
      (metadata) => onProgress?.({
        completed: photos.length,
        total: photos.length,
        currentFilename: `Building ZIP (${Math.round(metadata.percent)}%)`,
      })
    );
    const objectUrl = URL.createObjectURL(archiveBlob);
    try {
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = downloadFilename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } finally {
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    }
  }

  return { filename: downloadFilename, count: photos.length };
}
