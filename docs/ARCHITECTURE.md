# Physique – Architecture Overview

## 1. System Architecture

Physique is a privacy-first gym progress tracker built with React, TypeScript, Tailwind CSS, and Supabase (PostgreSQL + Private Storage + Auth).

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           React + TypeScript UI                         │
│  Dashboard  │  Progress Timeline  │  Compare Photos  │  Settings        │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
┌───────────────────────────────▼─────────────────────────────────────────┐
│                       Application Domain Services                       │
│  • EXIF Parser (exifr) & File Validation (format, size, dimensions)     │
│  • Analytics Engine (duration, monthly cadence, consistency streak)     │
│  • Archive Exporter (JSZip original binaries + metadata.json)           │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
┌───────────────────────────────▼─────────────────────────────────────────┐
│                     Repository Abstraction (DataLayer)                  │
├─────────────────────────────────┬───────────────────────────────────────┤
│   SupabaseRepository (Primary)  │   LocalVaultRepository (Fallback)     │
│   • Supabase Auth (JWT session) │   • IndexedDB (original Blob + meta)  │
│   • Postgres `progress_photos`  │   • Runs automatically when `.env`    │
│   • Postgres `user_settings`    │     Supabase credentials are unset    │
│   • Private Bucket + Signed URL │                                       │
└─────────────────────────────────┴───────────────────────────────────────┘
```

## 2. Core Data Principles

### Original Image Preservation
- Uploaded `File` objects are transmitted and persisted as raw untouched binary objects (`Blob` / Supabase Storage binary) with original `mime_type`, `file_size`, and dimensions (`width` × `height`).
- No client-side canvas re-encoding or lossy downscaling is performed before storage.

### Strict Date Handling (No Silent Today Assumption)
- EXIF metadata is extracted locally in the browser using `exifr` (`DateTimeOriginal`, `CreateDate`, `OffsetTimeOriginal`, `ModifyDate`).
- Parsed EXIF dates are validated against sanity bounds (`>= 1990-01-01` and not in the future) and stored using both an explicit calendar date (`taken_date: YYYY-MM-DD`) and an ordering timestamp (`taken_at`).
- Separating `taken_date` (`date`) from `taken_at` (`timestamptz`) prevents timezone offsets from shifting a progress photo across calendar days.
- If an image contains no usable EXIF date, `takenDate` remains empty (`null`) and the upload queue requires explicit user date selection before submission.

### Privacy & Security Model
- Supabase Storage bucket `progress-photos` is configured as `public = false`.
- Row Level Security (RLS) restricts `progress_photos`, `user_settings`, and `storage.objects` exclusively to `auth.uid() = user_id` / `(storage.foldername(name))[1] = auth.uid()::text`.
- Images are viewed exclusively via short-lived signed URLs (`createSignedUrl`) with in-memory TTL caching.
