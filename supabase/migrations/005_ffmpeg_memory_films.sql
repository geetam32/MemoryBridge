-- Migration 005: FFmpeg Family Memory-Film Backend
-- Adds 'ffmpeg_slideshow' provider, 'rendering' status, film versioning,
-- source approval tracking, atomic job claiming RPC, and permitted music tracks.

begin;

-- 1. Update video_jobs provider & status constraints
alter table public.video_jobs
  drop constraint if exists video_jobs_provider_check;

alter table public.video_jobs
  add constraint video_jobs_provider_check
  check (provider in ('ffmpeg_slideshow', 'magichour', 'replicate'));

alter table public.video_jobs
  drop constraint if exists video_jobs_status_check;

alter table public.video_jobs
  add constraint video_jobs_status_check
  check (status in ('queued', 'planning', 'generating_clips', 'composing', 'rendering', 'ready', 'failed'));

-- 2. Add versioning, input snapshot, source tracking, and atomic claiming columns
alter table public.video_jobs
  add column if not exists film_version_id uuid not null default gen_random_uuid(),
  add column if not exists version_number integer not null default 1 check (version_number >= 1),
  add column if not exists parent_job_id uuid references public.video_jobs(id) on delete set null,
  add column if not exists input_hash text,
  add column if not exists input_snapshot_json jsonb not null default '{}'::jsonb,
  add column if not exists source_memory_ids uuid[] not null default '{}',
  add column if not exists source_media_ids uuid[] not null default '{}',
  add column if not exists claim_token uuid,
  add column if not exists claimed_at timestamptz,
  add column if not exists claimed_by text,
  add column if not exists output_duration_seconds numeric(10, 3),
  add column if not exists output_metadata_json jsonb not null default '{}'::jsonb;

create index if not exists idx_video_jobs_patient_version
  on public.video_jobs (patient_id, film_version_id, created_at desc);

create index if not exists idx_video_jobs_status_claimed
  on public.video_jobs (status, claimed_at, created_at);

-- 3. Permitted background music tracks table (internal catalog)
create table if not exists public.permitted_music_tracks (
  id text primary key,
  title text not null check (char_length(trim(title)) between 1 and 160),
  mood text not null default 'calm',
  storage_bucket text,
  storage_path text,
  duration_seconds numeric(10, 3),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.permitted_music_tracks enable row level security;

drop policy if exists permitted_music_tracks_select_auth on public.permitted_music_tracks;
create policy permitted_music_tracks_select_auth on public.permitted_music_tracks
  for select to authenticated
  using (is_active = true);

insert into public.permitted_music_tracks (id, title, mood, is_active)
values
  ('gentle_morning', 'Gentle Morning Acoustic', 'calm', true),
  ('warm_evening', 'Warm Evening Strings', 'nostalgic', true),
  ('soft_flute', 'Soft Bamboo Flute', 'peaceful', true)
on conflict (id) do nothing;

-- 4. Atomic job claiming RPC so API background task and standalone worker cannot both render the same job
create or replace function public.claim_video_job(
  p_job_id uuid,
  p_worker_id text,
  p_stale_after_seconds integer default 600
)
returns setof public.video_jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claim_token uuid := gen_random_uuid();
begin
  return query
  update public.video_jobs
  set
    status = 'rendering',
    progress = greatest(progress, 10),
    attempts = attempts + 1,
    claim_token = v_claim_token,
    claimed_at = now(),
    claimed_by = p_worker_id,
    error_code = null,
    error_message = null,
    updated_at = now()
  where id = p_job_id
    and (
      status in ('queued', 'planning')
      or (
        status in ('rendering', 'generating_clips', 'composing')
        and (claimed_at is null or claimed_at < now() - make_interval(secs => greatest(60, p_stale_after_seconds)))
      )
    )
  returning *;
end;
$$;

revoke all on function public.claim_video_job(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.claim_video_job(uuid, text, integer) to service_role;

commit;
