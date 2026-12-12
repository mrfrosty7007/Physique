-- Physique – Gym Progress Tracker
-- Complete Supabase PostgreSQL Schema, Row Level Security (RLS), and Private Storage Configuration.
-- Run this script in your Supabase Dashboard -> SQL Editor (or via Supabase CLI migrations).

-- 1. Extensions
create extension if not exists pgcrypto;

-- 2. Updated-at trigger helper
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 3. Progress Photos Metadata Table
create table if not exists public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  storage_path text not null unique,
  taken_date date not null,
  taken_at timestamptz not null,
  date_source text not null check (date_source in ('exif', 'manual')),
  category text not null check (category in ('Front', 'Back', 'Side', 'Other')),
  notes text not null default '',
  original_filename text not null,
  mime_type text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 26214400),
  content_hash text,
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint progress_photos_storage_owner_prefix
    check (split_part(storage_path, '/', 1) = user_id::text)
);

-- Index for chronological timeline and filtering
create index if not exists idx_progress_photos_user_chronological
  on public.progress_photos (user_id, taken_date asc, taken_at asc, created_at asc);

create index if not exists idx_progress_photos_user_category
  on public.progress_photos (user_id, category);

create unique index if not exists idx_progress_photos_user_content_hash
  on public.progress_photos (user_id, content_hash)
  where content_hash is not null;

drop trigger if exists set_progress_photos_updated_at on public.progress_photos;
create trigger set_progress_photos_updated_at
  before update on public.progress_photos
  for each row
  execute function public.handle_updated_at();

-- 4. User Settings Table
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  default_category text not null default 'Front' check (default_category in ('Front', 'Back', 'Side', 'Other')),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_user_settings_updated_at on public.user_settings;
create trigger set_user_settings_updated_at
  before update on public.user_settings
  for each row
  execute function public.handle_updated_at();

-- 5. Enable Row Level Security (Privacy First)
alter table public.progress_photos enable row level security;
alter table public.user_settings enable row level security;

revoke all on public.progress_photos from anon;
revoke all on public.user_settings from anon;
grant select, insert, update, delete on public.progress_photos to authenticated;
grant select, insert, update, delete on public.user_settings to authenticated;

-- Policies for progress_photos
drop policy if exists "Users can view their own progress photos" on public.progress_photos;
create policy "Users can view their own progress photos"
  on public.progress_photos
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own progress photos" on public.progress_photos;
create policy "Users can insert their own progress photos"
  on public.progress_photos
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own progress photos" on public.progress_photos;
create policy "Users can update their own progress photos"
  on public.progress_photos
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own progress photos" on public.progress_photos;
create policy "Users can delete their own progress photos"
  on public.progress_photos
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Policies for user_settings
drop policy if exists "Users can view their own settings" on public.user_settings;
create policy "Users can view their own settings"
  on public.user_settings
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own settings" on public.user_settings;
create policy "Users can insert their own settings"
  on public.user_settings
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own settings" on public.user_settings;
create policy "Users can update their own settings"
  on public.user_settings
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own settings" on public.user_settings;
create policy "Users can delete their own settings"
  on public.user_settings
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 6. Private Storage Bucket Configuration
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'progress-photos',
  'progress-photos',
  false,
  26214400, -- 25 MB max per original image
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 26214400,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

-- Storage RLS Policies: Each user can only access files under their own <user_id>/<filename> path
drop policy if exists "Users can upload own progress photos" on storage.objects;
create policy "Users can upload own progress photos"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'progress-photos'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can read own progress photos" on storage.objects;
create policy "Users can read own progress photos"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'progress-photos'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can update own progress photos" on storage.objects;
create policy "Users can update own progress photos"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'progress-photos'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'progress-photos'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can delete own progress photos" on storage.objects;
create policy "Users can delete own progress photos"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'progress-photos'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
