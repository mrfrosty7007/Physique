# Physique — Gym Progress Tracker

A minimalist, privacy-first web application for tracking visual physique transformation chronologically over weeks, months, and years.

## Features

- **Dashboard**: Total photos, first photo date, latest upload date, total duration, quick preview of recent check-ins, and monthly upload consistency metrics.
- **Photo Upload & EXIF Date Extraction**: Single or batch multi-file upload supporting JPEG, PNG, WebP, and AVIF (up to 25 MB). Automatically extracts EXIF capture dates (`DateTimeOriginal`, `DateTimeDigitized`, `CreateDate`) without degrading original image quality. If usable EXIF metadata is absent, the app explicitly prompts you to select the date rather than assuming today's date.
- **Progress Timeline**: Chronological journey (oldest to newest) grouped by month and year, filterable by year, month, and category (`Front`, `Back`, `Side`, `Other`), with a full-resolution photo viewer, date/note editing, and confirmed deletion.
- **Before & After Comparison**: Side-by-side synchronized zoom & pan plus an interactive drag-wipe overlay slider with elapsed day calculation and pose filtering.
- **Settings & Privacy**: Default category preference, lossless `.zip` backup export of all original images + `manifest.json`, local IndexedDB storage footprint readout, individual deletion, and full data wipe. All data remains privately on your device with zero cloud servers or accounts.

## Quick Start

```bash
npm install
npm run dev
```

## Architecture & Offline PWA

- **100% Local-First Storage**: Photos (raw untouched `File`/`Blob`), EXIF dates, categories, notes, and user settings are persisted locally inside browser **IndexedDB** (`physique-local-vault-v1`), with automatic `navigator.storage.persist()` requests where supported.
- **Zero Cloud Backend**: No authentication, remote database, remote object storage, or external network requests are performed.
- **Offline PWA**: Service worker pre-caches the local app shell so launching standalone on Android or desktop works completely offline, including uploads, timeline filtering, comparisons, editing, deletion, and `.zip` backup exports.

## Verification

```bash
npm run typecheck
npm test
npm run build
```

## Android APK releases

The Capacitor Android wrapper can be built and published through GitHub Releases. Configure the signing-key Actions secrets and follow [docs/ANDROID_RELEASES.md](docs/ANDROID_RELEASES.md). Android users can check for a newer APK in **Settings → App Updates**; Android will ask the user to approve each installation.
