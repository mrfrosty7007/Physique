# Supabase Backend Setup Guide

Follow these steps to connect **Physique** to your Supabase project:

## 1. Create a Supabase Project
1. Sign in at [supabase.com](https://supabase.com) and create a new project.
2. Wait for the database provisioning to complete.

## 2. Apply Database Schema & Storage Policies
1. Open your Supabase Dashboard → **SQL Editor**.
2. Copy the entire contents of `supabase/migrations/001_initial_schema.sql`.
3. Paste and run the script. This creates:
   - `public.progress_photos` table + chronological indexes
   - `public.user_settings` table
   - Row Level Security (RLS) policies scoping all rows to `auth.uid() = user_id`
   - Private Storage bucket `progress-photos` (`public = false`, 25 MB limit)
   - Storage RLS policies scoping objects to `<user_id>/<photo_id>.<ext>`

## 3. Configure Authentication
1. Go to **Authentication → Providers → Email**.
2. Keep Email provider enabled. (For immediate testing without waiting on email verification, you can optionally disable "Confirm email" in **Authentication → Providers → Email**).

## 4. Configure Environment Variables
1. In the project root, copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. From Supabase Dashboard → **Project Settings → API**, copy:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon public key** → `VITE_SUPABASE_ANON_KEY`
3. Restart the dev server (`npm run dev`).
