# Physique — Gym Progress Tracker

A minimalist, privacy-first web application for tracking visual physique transformation chronologically over weeks, months, and years.

## Features

- **Dashboard**: Total photos, first photo date, latest upload date, total duration, quick preview of recent check-ins, and monthly upload consistency metrics.
- **Photo Upload & EXIF Date Extraction**: Single or batch multi-file upload supporting JPEG, PNG, WebP, and AVIF (up to 25 MB). Automatically extracts EXIF capture dates (`DateTimeOriginal`, `DateTimeDigitized`, `CreateDate`) without degrading original image quality. If usable EXIF metadata is absent, the app explicitly prompts you to select the date rather than assuming today's date.
- **Progress Timeline**: Chronological journey (oldest to newest) grouped by month and year, filterable by year, month, and category (`Front`, `Back`, `Side`, `Other`), with a full-resolution photo viewer, date/note editing, and confirmed deletion.
- **Before & After Comparison**: Side-by-side synchronized zoom & pan plus an interactive drag-wipe overlay slider with elapsed day calculation and pose filtering.
- **Settings & Privacy**: Default category preference, lossless `.zip` export of all original images + `manifest.json`, individual deletion, full data wipe, and private storage backed by Supabase Row Level Security (with automatic Local Browser Vault fallback when `.env` is unconfigured).

## Quick Start

```bash
npm install
npm run dev
```

## Connecting Supabase (PostgreSQL + Private Storage)

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Open your Supabase project → **SQL Editor** and run `supabase/migrations/001_initial_schema.sql`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env`.
4. Restart `npm run dev` and sign in / create an account.

## Deploying to Vercel

1. Push this repository to GitHub (`.env` is excluded by `.gitignore`).
2. Import the repository in **Vercel** (`Framework Preset: Vite`).
3. Add the required Environment Variables in **Vercel Project Settings → Environment Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Configure **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL**: `https://<your-project>.vercel.app`
   - **Redirect URLs**: `https://<your-project>.vercel.app/**` (plus `https://*-<your-scope>.vercel.app/**` for preview deployments, and `http://localhost:5173/**` for local dev).
5. `vercel.json` handles SPA client-side routing rewrites, strict security headers, immutable hashed asset caching, and `no-cache` headers for `/sw.js`.

## Verification

```bash
npm run typecheck
npm test
npm run build
```
