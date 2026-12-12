import type {
  AccountInfo,
  CreatePhotoInput,
  ProgressPhoto,
  StorageMode,
  UpdatePhotoInput,
  UserSettings,
} from '../types/physique';

export interface PhysiqueRepository {
  readonly mode: StorageMode;
  listPhotos(): Promise<ProgressPhoto[]>;
  uploadPhoto(input: CreatePhotoInput): Promise<ProgressPhoto>;
  updatePhoto(input: UpdatePhotoInput): Promise<ProgressPhoto>;
  deletePhoto(id: string): Promise<void>;
  deleteAllData(): Promise<void>;
  getPhotoBlob(photo: ProgressPhoto): Promise<Blob>;
  getSettings(): Promise<UserSettings>;
  updateSettings(settings: UserSettings): Promise<UserSettings>;
  getAccountInfo(): Promise<AccountInfo>;
}

export function sortPhotosChronologically(photos: ProgressPhoto[]): ProgressPhoto[] {
  return [...photos].sort((a, b) => {
    if (a.takenDate !== b.takenDate) {
      return a.takenDate.localeCompare(b.takenDate);
    }
    if (a.takenAt !== b.takenAt) {
      return a.takenAt.localeCompare(b.takenAt);
    }
    return a.createdAt.localeCompare(b.createdAt);
  });
}
