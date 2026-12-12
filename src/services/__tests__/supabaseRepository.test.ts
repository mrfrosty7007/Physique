import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseRepository } from '../supabaseRepository';

describe('SupabaseRepository', () => {
  it('uploads raw file to private user path, writes DB metadata, and uses signed URLs', async () => {
    const uploadMock = vi.fn<
      (
        path: string,
        file: File,
        options: { contentType: string; cacheControl: string; upsert: boolean }
      ) => Promise<{ error: null }>
    >(async () => ({ error: null }));
    const removeMock = vi.fn(async () => ({ error: null }));
    const createSignedUrlsMock = vi.fn(async (paths: string[]) => ({
      data: paths.map((path) => ({ path, signedUrl: `https://signed.local/${path}` })),
      error: null,
    }));

    const insertedRow = {
      id: 'photo-uuid-1',
      user_id: 'user-123',
      storage_path: 'user-123/photo-uuid-1.png',
      taken_date: '2026-05-01',
      taken_at: '2026-05-01T12:00:00Z',
      date_source: 'manual' as const,
      category: 'Front' as const,
      notes: 'Baseline check-in',
      original_filename: 'front.png',
      mime_type: 'image/png',
      file_size: 16,
      content_hash: null,
      width: 100,
      height: 100,
      created_at: '2026-05-01T12:00:00Z',
      updated_at: '2026-05-01T12:00:00Z',
    };

    const singleMock = vi.fn(async () => ({ data: insertedRow, error: null }));
    const selectMock = vi.fn(() => ({ single: singleMock }));
    const insertMock = vi.fn(() => ({ select: selectMock }));

    const mockClient = {
      auth: {
        getUser: vi.fn(async () => ({
          data: { user: { id: 'user-123', email: 'athlete@example.com' } },
          error: null,
        })),
      },
      storage: {
        from: vi.fn(() => ({
          upload: uploadMock,
          remove: removeMock,
          createSignedUrls: createSignedUrlsMock,
        })),
      },
      from: vi.fn(() => ({
        insert: insertMock,
      })),
    } as unknown as SupabaseClient;

    const repo = new SupabaseRepository(mockClient);
    const file = new File([new Uint8Array([1, 2, 3])], 'front.png', {
      type: 'image/png',
    });

    const saved = await repo.uploadPhoto({
      file,
      takenDate: '2026-05-01',
      takenTime: null,
      dateSource: 'manual',
      category: 'Front',
      notes: 'Baseline check-in',
      width: 100,
      height: 100,
    });

    expect(uploadMock).toHaveBeenCalledTimes(1);
    const [uploadedPath, uploadedBody, uploadOptions] = uploadMock.mock.calls[0];
    expect(uploadedPath).toMatch(/^user-123\/.+\.png$/);
    expect(uploadedBody).toBe(file); // Original file passed without compression
    expect(uploadOptions).toMatchObject({ contentType: 'image/png', upsert: false });

    expect(createSignedUrlsMock).toHaveBeenCalledTimes(1);
    expect(saved.imageUrl).toContain('https://signed.local/');
    expect(saved.takenDate).toBe('2026-05-01');
  });

  it('rolls back storage object if Postgres metadata insert fails', async () => {
    const uploadMock = vi.fn(async () => ({ error: null }));
    const removeMock = vi.fn(async () => ({ error: null }));

    const mockClient = {
      auth: {
        getUser: vi.fn(async () => ({
          data: { user: { id: 'user-123', email: 'athlete@example.com' } },
          error: null,
        })),
      },
      storage: {
        from: vi.fn(() => ({
          upload: uploadMock,
          remove: removeMock,
        })),
      },
      from: vi.fn(() => ({
        insert: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn(async () => ({
              data: null,
              error: { message: 'RLS violation' },
            })),
          })),
        })),
      })),
    } as unknown as SupabaseClient;

    const repo = new SupabaseRepository(mockClient);
    const file = new File([new Uint8Array([1, 2, 3])], 'front.png', {
      type: 'image/png',
    });

    await expect(
      repo.uploadPhoto({
        file,
        takenDate: '2026-05-01',
        takenTime: null,
        dateSource: 'manual',
        category: 'Front',
        notes: '',
        width: null,
        height: null,
      })
    ).rejects.toThrow('Database save failed: RLS violation');

    expect(removeMock).toHaveBeenCalledTimes(1);
  });

  it('deletes both DB record and private storage object on deletePhoto', async () => {
    const removeMock = vi.fn(async () => ({ error: null }));
    const eqDeleteUser = vi.fn(async () => ({ error: null }));
    const eqDeleteId = vi.fn(() => ({ eq: eqDeleteUser }));
    const deleteFn = vi.fn(() => ({ eq: eqDeleteId }));

    const singleSelect = vi.fn(async () => ({
      data: { storage_path: 'user-123/photo-uuid-1.png' },
      error: null,
    }));
    const eqSelectUser = vi.fn(() => ({ single: singleSelect }));
    const eqSelectId = vi.fn(() => ({ eq: eqSelectUser }));
    const selectFn = vi.fn(() => ({ eq: eqSelectId }));

    const mockClient = {
      auth: {
        getUser: vi.fn(async () => ({
          data: { user: { id: 'user-123', email: 'athlete@example.com' } },
          error: null,
        })),
      },
      storage: {
        from: vi.fn(() => ({
          remove: removeMock,
        })),
      },
      from: vi.fn(() => ({
        select: selectFn,
        delete: deleteFn,
      })),
    } as unknown as SupabaseClient;

    const repo = new SupabaseRepository(mockClient);
    await repo.deletePhoto('photo-uuid-1');

    expect(deleteFn).toHaveBeenCalledTimes(1);
    expect(removeMock).toHaveBeenCalledWith(['user-123/photo-uuid-1.png']);
  });
});
