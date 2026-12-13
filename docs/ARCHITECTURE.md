# Physique – Architecture Overview

## 1. System Architecture

Physique is a 100% local-first, privacy-focused gym progress tracker PWA built with React, TypeScript, Tailwind CSS, and browser IndexedDB.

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
├─────────────────────────────────────────────────────────────────────────┤
│                    LocalVaultRepository (IndexedDB)                     │
│  • `photos` store: metadata, calendar dates, categories, SHA-256 hash   │
│  • `blobs` store: original untouched `File`/`Blob` binary data          │
│  • `settings` store: default photo category preference                  │
│  • Zero cloud backends, accounts, or external API calls                 │
└─────────────────────────────────────────────────────────────────────────┘
```

## 2. Core Data Principles

### Original Image Preservation
- Uploaded `File` objects are persisted in IndexedDB as raw untouched binary objects (`Blob`) with original `mime_type`, `file_size`, and dimensions (`width` × `height`).
- No client-side canvas re-encoding or lossy downscaling is performed before storage.

### Strict Date Handling (No Silent Today Assumption)
- EXIF metadata is extracted locally in the browser using `exifr` (`DateTimeOriginal`, `CreateDate`, `OffsetTimeOriginal`, `ModifyDate`).
- Parsed EXIF dates are validated against sanity bounds (`>= 1990-01-01` and not in the future) and stored using both an explicit calendar date (`taken_date: YYYY-MM-DD`) and an ordering timestamp (`taken_at`).
- Separating `taken_date` (`date`) from `taken_at` (`timestamptz`) prevents timezone offsets from shifting a progress photo across calendar days.
- If an image contains no usable EXIF date, `takenDate` remains empty (`null`) and the upload queue requires explicit user date selection before submission.

### Privacy & Security Model
- Zero external servers, zero telemetry, and zero authentication: all images and metadata remain exclusively inside the local device browser origin (`physique-local-vault-v1`).
- SHA-256 content hashes prevent duplicate uploads cleanly before persisting blobs.
- Full-resolution `.zip` exports (`exportAllPhotosArchive`) bundle all original untouched binaries alongside `manifest.json` offline.
