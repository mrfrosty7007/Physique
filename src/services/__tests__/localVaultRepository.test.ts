import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalVaultRepository, normalizeIndexedDbError } from '../localVaultRepository';

function createInMemoryIndexedDb(options?: { failPutWith?: Error; blockedOnOpen?: boolean }) {
  const stores = new Map<string, Map<string, unknown>>([
    ['photos', new Map()],
    ['blobs', new Map()],
    ['settings', new Map()],
  ]);

    const makeRequest = <T,>(run: () => T, hooks?: { start: () => void; finish: () => void }) => {
      hooks?.start();
      const req: {
        result?: T;
        error: DOMException | Error | null;
        onsuccess: ((ev: Event) => void) | null;
        onerror: ((ev: Event) => void) | null;
      } = {
        error: null,
        onsuccess: null,
        onerror: null,
      };

      queueMicrotask(() => {
        try {
          req.result = run();
          req.onsuccess?.(new Event('success'));
        } catch (err) {
          req.error = err as Error;
          req.onerror?.(new Event('error'));
        } finally {
          hooks?.finish();
        }
      });

      return req as unknown as IDBRequest<T>;
    };

    const fakeFactory: Pick<IDBFactory, 'open'> = {
      open: () => {
        const openReq: {
          result?: IDBDatabase;
          error: DOMException | Error | null;
          onupgradeneeded: ((ev: IDBVersionChangeEvent) => void) | null;
          onblocked: ((ev: Event) => void) | null;
          onsuccess: ((ev: Event) => void) | null;
          onerror: ((ev: Event) => void) | null;
        } = {
          error: null,
          onupgradeneeded: null,
          onblocked: null,
          onsuccess: null,
          onerror: null,
        };

        queueMicrotask(() => {
          if (options?.blockedOnOpen) {
            openReq.onblocked?.(new Event('blocked'));
            return;
          }

          const fakeDb = {
            objectStoreNames: {
              contains: (name: string) => stores.has(name),
            },
            createObjectStore: (name: string) => {
              if (!stores.has(name)) stores.set(name, new Map());
              return {};
            },
            close: vi.fn(),
            transaction: (storeNames: string[], _mode?: IDBTransactionMode) => {
              let pendingRequests = 0;
              let terminated = false;
              let completionTimer: ReturnType<typeof setTimeout> | null = null;

              const scheduleComplete = () => {
                if (terminated || pendingRequests > 0) return;
                if (completionTimer) clearTimeout(completionTimer);
                completionTimer = setTimeout(() => {
                  completionTimer = null;
                  if (!terminated && pendingRequests === 0 && !tx.error) {
                    terminated = true;
                    tx.oncomplete?.(new Event('complete'));
                  }
                }, 0);
              };

              const txHooks = {
                start: () => {
                  pendingRequests += 1;
                  if (completionTimer) {
                    clearTimeout(completionTimer);
                    completionTimer = null;
                  }
                },
                finish: () => {
                  pendingRequests = Math.max(0, pendingRequests - 1);
                  scheduleComplete();
                },
              };

              const tx: {
                error: DOMException | Error | null;
                oncomplete: ((ev: Event) => void) | null;
                onerror: ((ev: Event) => void) | null;
                onabort: ((ev: Event) => void) | null;
                abort: () => void;
                objectStore: (name: string) => unknown;
              } = {
                error: null,
                oncomplete: null,
                onerror: null,
                onabort: null,
                abort: () => {
                  if (terminated) return;
                  terminated = true;
                  if (completionTimer) clearTimeout(completionTimer);
                  queueMicrotask(() => tx.onabort?.(new Event('abort')));
                },
                objectStore: (name: string) => {
                  if (!storeNames.includes(name)) {
                    throw new Error(`Store ${name} not in transaction`);
                  }
                  const storeMap = stores.get(name)!;
                  return {
                    getAll: () => makeRequest(() => Array.from(storeMap.values()), txHooks),
                    get: (key: string) => makeRequest(() => storeMap.get(key), txHooks),
                    put: (value: unknown, explicitKey?: string) => {
                      if (options?.failPutWith) {
                        terminated = true;
                        tx.error = options.failPutWith;
                        queueMicrotask(() => tx.onerror?.(new Event('error')));
                        return makeRequest(() => {
                          throw options.failPutWith;
                        }, txHooks);
                      }
                      return makeRequest(() => {
                        const key =
                          explicitKey ?? (value as { id: string }).id;
                        storeMap.set(key, value);
                        return key;
                      }, txHooks);
                    },
                    delete: (key: string) =>
                      makeRequest(() => {
                        storeMap.delete(key);
                        return undefined;
                      }, txHooks),
                    clear: () =>
                      makeRequest(() => {
                        storeMap.clear();
                        return undefined;
                      }, txHooks),
                  };
                },
              };

              scheduleComplete();
              return tx as unknown as IDBTransaction;
            },
          } as unknown as IDBDatabase;

          openReq.result = fakeDb;
          openReq.onupgradeneeded?.(new Event('upgradeneeded') as IDBVersionChangeEvent);
          openReq.onsuccess?.(new Event('success'));
        });

        return openReq as unknown as IDBOpenDBRequest;
      },
    };

    return { fakeFactory, stores };
}

describe('LocalVaultRepository', () => {
  const originalIndexedDb = globalThis.indexedDB;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock-local-url');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: originalIndexedDb,
      configurable: true,
      writable: true,
    });
  });

  it('normalizes QuotaExceededError and browser storage restriction DOMExceptions cleanly', () => {
    const quotaErr = Object.assign(new Error('Storage quota hit'), {
      name: 'QuotaExceededError',
    });
    expect(normalizeIndexedDbError(quotaErr, 'fallback').message).toMatch(
      /storage quota exceeded/i
    );

    const securityErr = Object.assign(new Error('Security'), {
      name: 'SecurityError',
    });
    expect(normalizeIndexedDbError(securityErr, 'fallback').message).toMatch(
      /unavailable or restricted/i
    );
  });

  it('rejects clearly when IndexedDB is unavailable', async () => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    const repo = new LocalVaultRepository();
    await expect(repo.listPhotos()).rejects.toThrow(/IndexedDB local storage is unavailable/i);
  });

  it('rejects clearly when database upgrade/open is blocked by another tab', async () => {
    const { fakeFactory } = createInMemoryIndexedDb({ blockedOnOpen: true });
    Object.defineProperty(globalThis, 'indexedDB', {
      value: fakeFactory,
      configurable: true,
      writable: true,
    });

    const repo = new LocalVaultRepository();
    await expect(repo.listPhotos()).rejects.toThrow(/blocked by another open tab/i);
  });

  it('persists photos locally, rejects duplicate contentHash, edits, retrieves raw blobs, and wipes clean', async () => {
    const { fakeFactory } = createInMemoryIndexedDb();
    Object.defineProperty(globalThis, 'indexedDB', {
      value: fakeFactory,
      configurable: true,
      writable: true,
    });

    const repo = new LocalVaultRepository();
    const rawFile = new File([new Uint8Array([1, 2, 3, 4])], 'checkin.jpg', {
      type: 'image/jpeg',
    });

    const saved = await repo.uploadPhoto({
      file: rawFile,
      takenDate: '2026-10-05',
      takenTime: '08:15:00',
      dateSource: 'exif',
      category: 'Front',
      notes: '  Morning fasted  ',
      contentHash: 'sha256-unique-hash-1',
      width: 1080,
      height: 1440,
    });

    expect(saved.notes).toBe('Morning fasted');
    expect(saved.fileSize).toBe(4);
    expect(saved.imageUrl).toBe('blob:mock-local-url');

    // Duplicate hash rejection
    await expect(
      repo.uploadPhoto({
        file: rawFile,
        takenDate: '2026-10-05',
        takenTime: '08:15:00',
        dateSource: 'exif',
        category: 'Front',
        notes: '',
        contentHash: 'sha256-unique-hash-1',
        width: 1080,
        height: 1440,
      })
    ).rejects.toThrow(/already stored on 2026-10-05/i);

    const listAfterUpload = await repo.listPhotos();
    expect(listAfterUpload).toHaveLength(1);

    const retrievedBlob = await repo.getPhotoBlob(saved);
    expect(retrievedBlob.size).toBe(4);

    const updated = await repo.updatePhoto({
      id: saved.id,
      takenDate: '2026-10-06',
      category: 'Side',
      notes: 'Corrected check-in day',
    });
    expect(updated.takenDate).toBe('2026-10-06');
    expect(updated.category).toBe('Side');

    await repo.updateSettings({ defaultCategory: 'Back' });
    expect(await repo.getSettings()).toEqual({ defaultCategory: 'Back' });

    const info = await repo.getAccountInfo();
    expect(info.mode).toBe('local');
    expect(info.storageLabel).toMatch(/IndexedDB/i);

    await repo.deleteAllData();
    expect(await repo.listPhotos()).toEqual([]);
  });

  it('surfaces a friendly QuotaExceededError when browser storage is full', async () => {
    const quotaErr = Object.assign(new Error('QuotaExceededError'), {
      name: 'QuotaExceededError',
    });
    const { fakeFactory } = createInMemoryIndexedDb({ failPutWith: quotaErr });
    Object.defineProperty(globalThis, 'indexedDB', {
      value: fakeFactory,
      configurable: true,
      writable: true,
    });

    const repo = new LocalVaultRepository();
    const rawFile = new File([new Uint8Array([9, 9])], 'big.png', { type: 'image/png' });

    await expect(
      repo.uploadPhoto({
        file: rawFile,
        takenDate: '2026-10-05',
        takenTime: null,
        dateSource: 'manual',
        category: 'Front',
        notes: '',
        contentHash: null,
        width: 100,
        height: 100,
      })
    ).rejects.toThrow(/Browser storage quota exceeded/i);
  });
});
