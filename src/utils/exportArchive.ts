import type { PhysiqueRepository } from '../services/repository';
import type { ProgressPhoto } from '../types/physique';
import { getExtensionForMime } from './validation';

export interface ExportProgress {
  completed: number;
  total: number;
  currentFilename: string;
}

export async function exportAllPhotosArchive(
  photos: ProgressPhoto[],
  repository: PhysiqueRepository,
  onProgress?: (progress: ExportProgress) => void
): Promise<{ filename: string; count: number }> {
  if (photos.length === 0) {
    throw new Error('There are no progress photos to export.');
  }

  const { default: JSZip } = await import('jszip');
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
    const shortId = photo.id.slice(0, 8);
    const archiveFilename = `${photo.takenDate}_${photo.category}_${shortId}.${ext}`;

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

  const archiveBlob = await zip.generateAsync({ type: 'blob' });
  const exportDate = new Date().toISOString().slice(0, 10);
  const downloadFilename = `physique-export-${exportDate}.zip`;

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

  return { filename: downloadFilename, count: photos.length };
}
