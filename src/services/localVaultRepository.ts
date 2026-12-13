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

export function normalizeIndexedDbError(error: unknown, fallbackMessage: string): Error {
  if (error instanceof Error) {
    const domName = error.name;
    if (domName === 'QuotaExceededError' || domName === 'NS_ERROR_DOM_QUOTA_REACHED') {
      return new Error(
        'Browser storage quota exceeded. Export a backup archive in Settings and delete older photos or free device space before adding more photos.'
      );
    }
    if (domName === 'SecurityError' || domName === 'InvalidStateError') {
      return new Error(
        'Local IndexedDB storage is unavailable or restricted in this browsing mode. Allow site storage permissions or exit private browsing.'
      );
    }
    if (domName === 'VersionError') {
      return new Error(
        'Local database schema version mismatch. Close other open tabs of Physique and reload the page.'
      );
    }
    if (error.message && error.message.trim().length > 0) {
      return error;
    }
  }
  return new Error(fallbackMessage);
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined' || indexedDB === null) {
      reject(
        new Error(
          'IndexedDB local storage is unavailable in this browser. Enable site storage or use a modern browser.'
        )
      );
      return;
    }

    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(normalizeIndexedDbError(error, 'Failed to open local IndexedDB vault.'));
      return;
    }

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

    request.onblocked = () => {
      reject(
        new Error(
          'Local database is blocked by another open tab. Close duplicate Physique tabs and try again.'
        )
      );
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(normalizeIndexedDbError(request.error, 'Failed to open local database.'));
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(normalizeIndexedDbError(request.error, 'IndexedDB request failed.'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(normalizeIndexedDbError(tx.error, 'IndexedDB transaction failed.'));
    tx.onabort = () =>
      reject(normalizeIndexedDbError(tx.error, 'IndexedDB transaction aborted.'));
  });
}

export class LocalVaultRepository implements PhysiqueRepository {
  readonly mode = 'local' as const;
  private readonly objectUrlCache = new Map<string, string>();
  private persistencePromise: Promise<boolean | null> | null = null;

  private ensurePersistentStorage(): Promise<boolean | null> {
    if (this.persistencePromise) {
      return this.persistencePromise;
    }

    this.persistencePromise = (async () => {
      if (typeof navigator === 'undefined' || !navigator.storage) {
        return null;
      }
      try {
        if (typeof navigator.storage.persisted === 'function') {
          const alreadyPersisted = await navigator.storage.persisted();
          if (alreadyPersisted) return true;
        }
        if (typeof navigator.storage.persist === 'function') {
          return await navigator.storage.persist();
        }
      } catch {
        return null;
      }
      return null;
    })();

    return this.persistencePromise;
  }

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
    void this.ensurePersistentStorage();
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
    const ext = getExtensionForMime(
      input.validatedMimeType || input.file.type,
      input.file.name
    );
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
      mimeType: input.validatedMimeType || input.file.type || `image/${ext}`,
      fileSize: input.file.size,
      contentHash: input.contentHash ?? null,
      width: input.width,
      height: input.height,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    void this.ensurePersistentStorage();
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
          try {
            tx.abort();
          } catch {
            // Ignore abort errors when transaction already closing
          }
          throw new Error(
            `"${input.file.name}" is already stored on ${duplicate.takenDate}. Duplicate uploads are skipped.`
          );
        }
      }
      photosStore.put(record);
      // Store raw untouched File/Blob directly with zero recompression
      tx.objectStore(BLOBS_STORE).put(input.file, id);
      await transactionDone(tx);
    } catch (error) {
      throw normalizeIndexedDbError(error, 'Failed to store photo in local IndexedDB vault.');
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
    const isPersistentStorageGranted = await this.ensurePersistentStorage();
    let usageBytes: number | null = null;
    let quotaBytes: number | null = null;

    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        usageBytes = typeof estimate.usage === 'number' ? estimate.usage : null;
        quotaBytes = typeof estimate.quota === 'number' ? estimate.quota : null;
      } catch {
        // StorageManager.estimate() is optional across browsers
      }
    }

    return {
      mode: 'local',
      storageLabel: 'On-Device IndexedDB Vault',
      userId: LOCAL_USER_ID,
      isPersistentStorageGranted,
      usageBytes,
      quotaBytes,
    };
  }
}
