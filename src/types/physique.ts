export type PhotoCategory = 'Front' | 'Back' | 'Side' | 'Other';

export const PHOTO_CATEGORIES: readonly PhotoCategory[] = [
  'Front',
  'Back',
  'Side',
  'Other',
] as const;

export type DateSource = 'exif' | 'manual';

export type StorageMode = 'local';

export type NavTab = 'dashboard' | 'timeline' | 'compare' | 'settings';

export interface ProgressPhoto {
  id: string;
  userId: string;
  storagePath: string;
  takenDate: string; // YYYY-MM-DD calendar date
  takenAt: string; // ISO timestamp used for chronological intra-day ordering
  dateSource: DateSource;
  category: PhotoCategory;
  notes: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  contentHash?: string | null;
  width: number | null;
  height: number | null;
  createdAt: string;
  updatedAt: string;
  imageUrl?: string;
}

export interface CreatePhotoInput {
  file: File;
  /** MIME type resolved from the file signature during validation. */
  validatedMimeType?: string;
  takenDate: string; // YYYY-MM-DD
  takenTime: string | null;
  dateSource: DateSource;
  category: PhotoCategory;
  notes: string;
  contentHash?: string | null;
  width: number | null;
  height: number | null;
}

export interface UpdatePhotoInput {
  id: string;
  takenDate: string;
  takenTime?: string | null;
  dateSource?: DateSource;
  category: PhotoCategory;
  notes: string;
}

export interface UserSettings {
  defaultCategory: PhotoCategory;
}

export interface AccountInfo {
  mode: StorageMode;
  storageLabel: string;
  userId: string;
  isPersistentStorageGranted: boolean | null;
  usageBytes: number | null;
  quotaBytes: number | null;
}

export interface UploadDraft {
  clientId: string;
  file: File;
  previewUrl: string;
  takenDate: string | null;
  takenTime: string | null;
  dateSource: DateSource | null;
  exifStatus: 'parsing' | 'found' | 'missing' | 'invalid';
  exifLabel: string | null;
  category: PhotoCategory;
  notes: string;
  width: number | null;
  height: number | null;
  contentHash: string | null;
  validatedMimeType: string | null;
  validationError: string | null;
  uploadStatus?: 'idle' | 'uploading' | 'uploaded' | 'error';
  uploadError?: string | null;
}
