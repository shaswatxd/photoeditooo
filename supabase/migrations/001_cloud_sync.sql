-- PhotoEditooo optional cloud sync schema (Supabase / Postgres)
-- Follows Supabase RLS performance & security best practices.

-- 1. Synced user preferences (Settings + custom Actions/Macros)
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  actions jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_preferences enable row level security;

drop policy if exists "Users read own preferences" on public.user_preferences;
create policy "Users read own preferences"
  on public.user_preferences for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users insert own preferences" on public.user_preferences;
create policy "Users insert own preferences"
  on public.user_preferences for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users update own preferences" on public.user_preferences;
create policy "Users update own preferences"
  on public.user_preferences for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 2. Cloud project metadata (actual JSON blob lives in private Storage bucket "projects")
create table if not exists public.cloud_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  size_bytes integer not null check (size_bytes >= 0),
  storage_path text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cloud_projects_user_updated_idx
  on public.cloud_projects (user_id, updated_at desc);

alter table public.cloud_projects enable row level security;

drop policy if exists "Users read own projects" on public.cloud_projects;
create policy "Users read own projects"
  on public.cloud_projects for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users insert own projects" on public.cloud_projects;
create policy "Users insert own projects"
  on public.cloud_projects for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users update own projects" on public.cloud_projects;
create policy "Users update own projects"
  on public.cloud_projects for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users delete own projects" on public.cloud_projects;
create policy "Users delete own projects"
  on public.cloud_projects for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Automatic updated_at trigger with locked search_path
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists touch_user_preferences_updated_at on public.user_preferences;
create trigger touch_user_preferences_updated_at
  before update on public.user_preferences
  for each row execute function public.touch_updated_at();

drop trigger if exists touch_cloud_projects_updated_at on public.cloud_projects;
create trigger touch_cloud_projects_updated_at
  before update on public.cloud_projects
  for each row execute function public.touch_updated_at();

-- 4. Private Storage bucket for project files (50 MB max per file)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('projects', 'projects', false, 52428800, array['application/json'])
on conflict (id) do update
set public = false,
    file_size_limit = 52428800,
    allowed_mime_types = array['application/json'];

drop policy if exists "Users read own project blobs" on storage.objects;
create policy "Users read own project blobs"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'projects' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users upload own project blobs" on storage.objects;
create policy "Users upload own project blobs"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'projects' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users update own project blobs" on storage.objects;
create policy "Users update own project blobs"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'projects' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'projects' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users delete own project blobs" on storage.objects;
create policy "Users delete own project blobs"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'projects' and (storage.foldername(name))[1] = (select auth.uid())::text);
