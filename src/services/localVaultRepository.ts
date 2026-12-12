import type {
  AccountInfo,
  CreatePhotoInput,
  ProgressPhoto,
  UpdatePhotoInput,
  UserSettings,
} from '../types/physique';
import { buildTakenAtIso, extractTimeFromIso } from '../utils/date';
import { getExtensionForMime } from '../utils/validation';
import { sortPhotosChronologically, type PhysiqueRepository } from './repository';

const DB_NAME = 'physique-local-vault-v1';
const DB_VERSION = 1;
const PHOTOS_STORE = 'photos';
const BLOBS_STORE = 'blobs';
const SETTINGS_STORE = 'settings';
const SETTINGS_KEY = 'default';
const LOCAL_USER_ID = 'local-vault-user';

const DEFAULT_SETTINGS: UserSettings = {
  defaultCategory: 'Front',
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PHOTOS_STORE)) {
        db.createObjectStore(PHOTOS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(BLOBS_STORE)) {
        db.createObjectStore(BLOBS_STORE);
      }
      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open local database.'));
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
  });
}

export class LocalVaultRepository implements PhysiqueRepository {
  readonly mode = 'local' as const;
  private readonly objectUrlCache = new Map<string, string>();

  private getOrCreateObjectUrl(id: string, blob: Blob): string {
    const existing = this.objectUrlCache.get(id);
    if (existing) return existing;
    const url = URL.createObjectURL(blob);
    this.objectUrlCache.set(id, url);
    return url;
  }

  private revokeObjectUrl(id: string): void {
    const existing = this.objectUrlCache.get(id);
    if (existing) {
      URL.revokeObjectURL(existing);
      this.objectUrlCache.delete(id);
    }
  }

  async listPhotos(): Promise<ProgressPhoto[]> {
    const db = await openDatabase();
    try {
      const tx = db.transaction([PHOTOS_STORE, BLOBS_STORE], 'readonly');
      const photosStore = tx.objectStore(PHOTOS_STORE);
      const blobsStore = tx.objectStore(BLOBS_STORE);

      const rawPhotos = await requestToPromise<ProgressPhoto[]>(photosStore.getAll());
      const hydrated = await Promise.all(
        rawPhotos.map(async (photo) => {
          const blob = await requestToPromise<Blob | undefined>(blobsStore.get(photo.id));
          return {
            ...photo,
            imageUrl: blob ? this.getOrCreateObjectUrl(photo.id, blob) : undefined,
          };
        })
      );

      await transactionDone(tx);
      return sortPhotosChronologically(hydrated);
    } finally {
      db.close();
    }
  }

  async uploadPhoto(input: CreatePhotoInput): Promise<ProgressPhoto> {
    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const ext = getExtensionForMime(input.file.type, input.file.name);
    const storagePath = `local/${id}.${ext}`;

    const record: ProgressPhoto = {
      id,
      userId: LOCAL_USER_ID,
      storagePath,
      takenDate: input.takenDate,
      takenAt: buildTakenAtIso(input.takenDate, input.takenTime),
      dateSource: input.dateSource,
      category: input.category,
      notes: input.notes.trim(),
      originalFilename: input.file.name,
      mimeType: input.file.type || `image/${ext}`,
      fileSize: input.file.size,
      contentHash: input.contentHash ?? null,
      width: input.width,
      height: input.height,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const db = await openDatabase();
    try {
      const tx = db.transaction([PHOTOS_STORE, BLOBS_STORE], 'readwrite');
      const photosStore = tx.objectStore(PHOTOS_STORE);
      if (record.contentHash) {
        const existingAll = await requestToPromise<ProgressPhoto[]>(photosStore.getAll());
        const duplicate = existingAll.find(
          (item) => item.contentHash && item.contentHash === record.contentHash
        );
        if (duplicate) {
          throw new Error(
            `"${input.file.name}" is already stored on ${duplicate.takenDate}. Duplicate uploads are skipped.`
          );
        }
      }
      photosStore.put(record);
      // Store raw untouched File/Blob directly with zero recompression
      tx.objectStore(BLOBS_STORE).put(input.file, id);
      await transactionDone(tx);
    } finally {
      db.close();
    }

    return {
      ...record,
      imageUrl: this.getOrCreateObjectUrl(id, input.file),
    };
  }

  async updatePhoto(input: UpdatePhotoInput): Promise<ProgressPhoto> {
    const db = await openDatabase();
    try {
      const tx = db.transaction([PHOTOS_STORE, BLOBS_STORE], 'readwrite');
      const photosStore = tx.objectStore(PHOTOS_STORE);
      const blobsStore = tx.objectStore(BLOBS_STORE);

      const existing = await requestToPromise<ProgressPhoto | undefined>(photosStore.get(input.id));
      if (!existing) {
        throw new Error('Photo not found.');
      }

      const existingTime = extractTimeFromIso(existing.takenAt);
      const updated: ProgressPhoto = {
        ...existing,
        takenDate: input.takenDate,
        takenAt: buildTakenAtIso(input.takenDate, input.takenTime ?? existingTime),
        dateSource: input.dateSource ?? existing.dateSource,
        category: input.category,
        notes: input.notes.trim(),
        updatedAt: new Date().toISOString(),
      };

      photosStore.put(updated);
      const blob = await requestToPromise<Blob | undefined>(blobsStore.get(input.id));
      await transactionDone(tx);

      return {
        ...updated,
        imageUrl: blob ? this.getOrCreateObjectUrl(input.id, blob) : existing.imageUrl,
      };
    } finally {
      db.close();
    }
  }

  async deletePhoto(id: string): Promise<void> {
    const db = await openDatabase();
    try {
      const tx = db.transaction([PHOTOS_STORE, BLOBS_STORE], 'readwrite');
      tx.objectStore(PHOTOS_STORE).delete(id);
      tx.objectStore(BLOBS_STORE).delete(id);
      await transactionDone(tx);
      this.revokeObjectUrl(id);
    } finally {
      db.close();
    }
  }

  async deleteAllData(): Promise<void> {
    const db = await openDatabase();
    try {
      const tx = db.transaction([PHOTOS_STORE, BLOBS_STORE, SETTINGS_STORE], 'readwrite');
      tx.objectStore(PHOTOS_STORE).clear();
      tx.objectStore(BLOBS_STORE).clear();
      tx.objectStore(SETTINGS_STORE).clear();
      await transactionDone(tx);

      for (const id of Array.from(this.objectUrlCache.keys())) {
        this.revokeObjectUrl(id);
      }
    } finally {
      db.close();
    }
  }

  async getPhotoBlob(photo: ProgressPhoto): Promise<Blob> {
    const db = await openDatabase();
    try {
      const tx = db.transaction([BLOBS_STORE], 'readonly');
      const blob = await requestToPromise<Blob | undefined>(
        tx.objectStore(BLOBS_STORE).get(photo.id)
      );
      await transactionDone(tx);
      if (!blob) {
        throw new Error(`Original image data missing for ${photo.originalFilename}.`);
      }
      return blob;
    } finally {
      db.close();
    }
  }

  async getSettings(): Promise<UserSettings> {
    const db = await openDatabase();
    try {
      const tx = db.transaction([SETTINGS_STORE], 'readonly');
      const saved = await requestToPromise<UserSettings | undefined>(
        tx.objectStore(SETTINGS_STORE).get(SETTINGS_KEY)
      );
      await transactionDone(tx);
      return saved ?? DEFAULT_SETTINGS;
    } finally {
      db.close();
    }
  }

  async updateSettings(settings: UserSettings): Promise<UserSettings> {
    const db = await openDatabase();
    try {
      const tx = db.transaction([SETTINGS_STORE], 'readwrite');
      tx.objectStore(SETTINGS_STORE).put(settings, SETTINGS_KEY);
      await transactionDone(tx);
      return settings;
    } finally {
      db.close();
    }
  }

  async getAccountInfo(): Promise<AccountInfo> {
    return {
      mode: 'local',
      email: null,
      userId: LOCAL_USER_ID,
    };
  }
}
