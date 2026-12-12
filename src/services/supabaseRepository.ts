import type { SupabaseClient } from '@supabase/supabase-js';
import { PROGRESS_PHOTOS_BUCKET } from '../lib/supabase';
import type {
  AccountInfo,
  CreatePhotoInput,
  PhotoCategory,
  ProgressPhoto,
  UpdatePhotoInput,
  UserSettings,
} from '../types/physique';
import { buildTakenAtIso, extractTimeFromIso } from '../utils/date';
import { getExtensionForMime } from '../utils/validation';
import { sortPhotosChronologically, type PhysiqueRepository } from './repository';

interface ProgressPhotoRow {
  id: string;
  user_id: string;
  storage_path: string;
  taken_date: string;
  taken_at: string;
  date_source: 'exif' | 'manual';
  category: PhotoCategory;
  notes: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  content_hash: string | null;
  width: number | null;
  height: number | null;
  created_at: string;
  updated_at: string;
}

interface CachedSignedUrl {
  url: string;
  expiresAtMs: number;
}

const SIGNED_URL_TTL_SECONDS = 3600;
const SIGNED_URL_REFRESH_BUFFER_MS = 10 * 60 * 1000;

function mapRowToPhoto(row: ProgressPhotoRow, imageUrl?: string): ProgressPhoto {
  return {
    id: row.id,
    userId: row.user_id,
    storagePath: row.storage_path,
    takenDate: row.taken_date,
    takenAt: row.taken_at,
    dateSource: row.date_source,
    category: row.category,
    notes: row.notes ?? '',
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    fileSize: Number(row.file_size),
    contentHash: row.content_hash ?? null,
    width: row.width,
    height: row.height,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    imageUrl,
  };
}

export class SupabaseRepository implements PhysiqueRepository {
  readonly mode = 'supabase' as const;
  private readonly client: SupabaseClient;
  private readonly signedUrlCache = new Map<string, CachedSignedUrl>();

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  clearCache(): void {
    this.signedUrlCache.clear();
  }

  private async requireUser() {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) {
      throw new Error('Authentication required to access your progress photos.');
    }
    return data.user;
  }

  private async resolveSignedUrls(paths: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    const now = Date.now();
    const missingPaths: string[] = [];

    for (const path of paths) {
      const cached = this.signedUrlCache.get(path);
      if (cached && cached.expiresAtMs - SIGNED_URL_REFRESH_BUFFER_MS > now) {
        result.set(path, cached.url);
      } else {
        missingPaths.push(path);
      }
    }

    if (missingPaths.length === 0) {
      return result;
    }

    const { data, error } = await this.client.storage
      .from(PROGRESS_PHOTOS_BUCKET)
      .createSignedUrls(missingPaths, SIGNED_URL_TTL_SECONDS);

    if (error) {
      throw new Error(`Failed to generate signed URLs: ${error.message}`);
    }

    const expiresAtMs = now + SIGNED_URL_TTL_SECONDS * 1000;
    for (const entry of data ?? []) {
      if (entry.path && entry.signedUrl) {
        this.signedUrlCache.set(entry.path, {
          url: entry.signedUrl,
          expiresAtMs,
        });
        result.set(entry.path, entry.signedUrl);
      }
    }

    return result;
  }

  async listPhotos(): Promise<ProgressPhoto[]> {
    const user = await this.requireUser();
    const { data, error } = await this.client
      .from('progress_photos')
      .select('*')
      .eq('user_id', user.id)
      .order('taken_date', { ascending: true })
      .order('taken_at', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(`Failed to load progress photos: ${error.message}`);
    }

    const rows = (data ?? []) as ProgressPhotoRow[];
    if (rows.length === 0) return [];

    const urlMap = await this.resolveSignedUrls(rows.map((r) => r.storage_path));
    return sortPhotosChronologically(
      rows.map((row) => mapRowToPhoto(row, urlMap.get(row.storage_path)))
    );
  }

  async uploadPhoto(input: CreatePhotoInput): Promise<ProgressPhoto> {
    const user = await this.requireUser();
    const photoId = crypto.randomUUID();
    const ext = getExtensionForMime(input.file.type, input.file.name);
    const storagePath = `${user.id}/${photoId}.${ext}`;

    // Upload raw untouched file without modifying bytes or quality
    const { error: uploadError } = await this.client.storage
      .from(PROGRESS_PHOTOS_BUCKET)
      .upload(storagePath, input.file, {
        contentType: input.file.type || `image/${ext}`,
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadError) {
      throw new Error(`Storage upload failed: ${uploadError.message}`);
    }

    const takenAt = buildTakenAtIso(input.takenDate, input.takenTime);

    const { data, error: insertError } = await this.client
      .from('progress_photos')
      .insert({
        id: photoId,
        user_id: user.id,
        storage_path: storagePath,
        taken_date: input.takenDate,
        taken_at: takenAt,
        date_source: input.dateSource,
        category: input.category,
        notes: input.notes.trim(),
        original_filename: input.file.name,
        mime_type: input.file.type || `image/${ext}`,
        file_size: input.file.size,
        content_hash: input.contentHash ?? null,
        width: input.width,
        height: input.height,
      })
      .select('*')
      .single();

    if (insertError || !data) {
      // Roll back uploaded file so storage does not accumulate orphans
      await this.client.storage.from(PROGRESS_PHOTOS_BUCKET).remove([storagePath]);
      if (insertError?.code === '23505') {
        throw new Error(`"${input.file.name}" has already been uploaded to your vault.`);
      }
      throw new Error(`Database save failed: ${insertError?.message ?? 'Unknown error'}`);
    }

    const row = data as ProgressPhotoRow;
    const urlMap = await this.resolveSignedUrls([row.storage_path]);
    return mapRowToPhoto(row, urlMap.get(row.storage_path));
  }

  async updatePhoto(input: UpdatePhotoInput): Promise<ProgressPhoto> {
    const user = await this.requireUser();

    const { data: existingData, error: fetchError } = await this.client
      .from('progress_photos')
      .select('*')
      .eq('id', input.id)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !existingData) {
      throw new Error('Could not find photo to update.');
    }

    const existing = existingData as ProgressPhotoRow;
    const existingTime = extractTimeFromIso(existing.taken_at);

    const { data, error } = await this.client
      .from('progress_photos')
      .update({
        taken_date: input.takenDate,
        taken_at: buildTakenAtIso(input.takenDate, input.takenTime ?? existingTime),
        date_source: input.dateSource ?? existing.date_source,
        category: input.category,
        notes: input.notes.trim(),
      })
      .eq('id', input.id)
      .eq('user_id', user.id)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to update photo: ${error?.message ?? 'Unknown error'}`);
    }

    const row = data as ProgressPhotoRow;
    const urlMap = await this.resolveSignedUrls([row.storage_path]);
    return mapRowToPhoto(row, urlMap.get(row.storage_path));
  }

  async deletePhoto(id: string): Promise<void> {
    const user = await this.requireUser();

    const { data: existing, error: fetchError } = await this.client
      .from('progress_photos')
      .select('storage_path')
      .eq('id', id)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !existing) {
      throw new Error('Photo not found or access denied.');
    }

    const storagePath = (existing as { storage_path: string }).storage_path;

    const { error: deleteRowError } = await this.client
      .from('progress_photos')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (deleteRowError) {
      throw new Error(`Failed to delete photo record: ${deleteRowError.message}`);
    }

    const { error: storageError } = await this.client.storage
      .from(PROGRESS_PHOTOS_BUCKET)
      .remove([storagePath]);

    if (storageError) {
      throw new Error(`Record deleted, but storage cleanup failed: ${storageError.message}`);
    }

    this.signedUrlCache.delete(storagePath);
  }

  async deleteAllData(): Promise<void> {
    const user = await this.requireUser();
    const { data, error } = await this.client
      .from('progress_photos')
      .select('storage_path')
      .eq('user_id', user.id);

    if (error) {
      throw new Error(`Failed to enumerate photos for deletion: ${error.message}`);
    }

    const paths = ((data ?? []) as Array<{ storage_path: string }>).map((row) => row.storage_path);
    if (paths.length > 0) {
      // Remove in batches of 100 to respect storage API batch limits
      for (let i = 0; i < paths.length; i += 100) {
        const batch = paths.slice(i, i + 100);
        const { error: removeError } = await this.client.storage
          .from(PROGRESS_PHOTOS_BUCKET)
          .remove(batch);
        if (removeError) {
          throw new Error(`Failed to remove stored images: ${removeError.message}`);
        }
      }
    }

    const { error: dbError } = await this.client
      .from('progress_photos')
      .delete()
      .eq('user_id', user.id);

    if (dbError) {
      throw new Error(`Failed to clear photo metadata: ${dbError.message}`);
    }

    await this.client.from('user_settings').delete().eq('user_id', user.id);
    this.signedUrlCache.clear();
  }

  async getPhotoBlob(photo: ProgressPhoto): Promise<Blob> {
    await this.requireUser();
    const { data, error } = await this.client.storage
      .from(PROGRESS_PHOTOS_BUCKET)
      .download(photo.storagePath);

    if (error || !data) {
      throw new Error(`Failed to download ${photo.originalFilename}: ${error?.message ?? 'Empty response'}`);
    }
    return data;
  }

  async getSettings(): Promise<UserSettings> {
    const user = await this.requireUser();
    const { data, error } = await this.client
      .from('user_settings')
      .select('default_category')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to load settings: ${error.message}`);
    }

    return {
      defaultCategory: (data?.default_category as PhotoCategory | undefined) ?? 'Front',
    };
  }

  async updateSettings(settings: UserSettings): Promise<UserSettings> {
    const user = await this.requireUser();
    const { data, error } = await this.client
      .from('user_settings')
      .upsert(
        {
          user_id: user.id,
          default_category: settings.defaultCategory,
        },
        { onConflict: 'user_id' }
      )
      .select('default_category')
      .single();

    if (error || !data) {
      throw new Error(`Failed to save settings: ${error?.message ?? 'Unknown error'}`);
    }

    return {
      defaultCategory: data.default_category as PhotoCategory,
    };
  }

  async getAccountInfo(): Promise<AccountInfo> {
    const user = await this.requireUser();
    return {
      mode: 'supabase',
      email: user.email ?? null,
      userId: user.id,
    };
  }
}
