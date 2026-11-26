-- Phase 3+: Reminiscence Sessions, Conversation Turns, Caregiver Observations,
-- Video Generation Jobs, Adaptive Recommendations, In-App Notifications,
-- and Private Storage Policies for voice-recordings & generated-video.
-- Depends on 001_auth_and_patients.sql and 002_memories_media_and_approvals.sql.

begin;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- 1.1 reminiscence_sessions
create table if not exists public.reminiscence_sessions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  collection_id uuid references public.memory_collections(id) on delete set null,
  title text not null default 'Guided Reminiscence Session'
    check (char_length(trim(title)) between 1 and 160),
  language text not null default 'en'
    check (language in ('en', 'te', 'mixed')),
  status text not null default 'active'
    check (status in ('active', 'paused', 'completed')),
  access_token_hash text not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reminiscence_sessions_patient_started
  on public.reminiscence_sessions (patient_id, started_at desc);

-- 1.2 session_activities
create table if not exists public.session_activities (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.reminiscence_sessions(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  memory_id uuid references public.memories(id) on delete set null,
  activity_type text not null
    check (activity_type in ('view_memory', 'play_audio', 'voice_turn', 'watch_video', 'pause', 'resume')),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_session_activities_session
  on public.session_activities (session_id, created_at);

create index if not exists idx_session_activities_patient
  on public.session_activities (patient_id, created_at desc);

-- 1.3 conversation_turns
create table if not exists public.conversation_turns (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.reminiscence_sessions(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  role text not null check (role in ('patient', 'companion')),
  language text not null default 'en' check (language in ('en', 'te', 'mixed')),
  transcript_text text not null default '',
  response_text text not null default '',
  referenced_memory_ids uuid[] not null default '{}',
  is_uncertain boolean not null default false,
  audio_storage_path text,
  provider text not null default 'gemini',
  model text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_conversation_turns_session
  on public.conversation_turns (session_id, created_at);

-- 1.4 caregiver_observations
create table if not exists public.caregiver_observations (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  session_id uuid references public.reminiscence_sessions(id) on delete set null,
  author_id uuid not null references auth.users(id) on delete cascade,
  note text not null check (char_length(trim(note)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_caregiver_observations_patient
  on public.caregiver_observations (patient_id, created_at desc);

-- 1.5 video_jobs
create table if not exists public.video_jobs (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  collection_id uuid references public.memory_collections(id) on delete set null,
  title text not null default 'Memory Video Recreation'
    check (char_length(trim(title)) between 1 and 160),
  provider text not null default 'magichour'
    check (provider in ('magichour', 'replicate')),
  idempotency_key text not null,
  status text not null default 'queued'
    check (status in ('queued', 'planning', 'generating_clips', 'composing', 'ready', 'failed')),
  approval_status text not null default 'pending_review'
    check (approval_status in ('pending_review', 'approved', 'rejected')),
  progress integer not null default 0 check (progress between 0 and 100),
  storyboard_json jsonb not null default '[]'::jsonb,
  clips_json jsonb not null default '[]'::jsonb,
  settings_json jsonb not null default '{}'::jsonb,
  output_bucket text check (output_bucket is null or output_bucket = 'generated-video'),
  output_path text,
  error_code text,
  error_message text,
  attempts integer not null default 0 check (attempts >= 0),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (patient_id, idempotency_key)
);

create index if not exists idx_video_jobs_patient_status
  on public.video_jobs (patient_id, status, created_at desc);

-- 1.6 recommendations
create table if not exists public.recommendations (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 160),
  recommendation_text text not null check (char_length(trim(recommendation_text)) between 1 and 2000),
  basis_json jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'dismissed', 'edited')),
  edited_text text,
  acted_by uuid references auth.users(id) on delete set null,
  acted_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_recommendations_patient
  on public.recommendations (patient_id, created_at desc);

-- 1.7 notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  caregiver_id uuid not null references auth.users(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete cascade,
  kind text not null check (kind in ('memory_review', 'video_ready', 'video_failed', 'reminder')),
  title text not null check (char_length(trim(title)) between 1 and 160),
  message text not null check (char_length(trim(message)) between 1 and 500),
  link_path text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_caregiver_unread
  on public.notifications (caregiver_id, is_read, created_at desc);

-- ============================================================================
-- 2. TRIGGERS (updated_at)
-- ============================================================================

drop trigger if exists set_reminiscence_sessions_updated_at on public.reminiscence_sessions;
create trigger set_reminiscence_sessions_updated_at
  before update on public.reminiscence_sessions
  for each row execute function public.set_updated_at();

drop trigger if exists set_caregiver_observations_updated_at on public.caregiver_observations;
create trigger set_caregiver_observations_updated_at
  before update on public.caregiver_observations
  for each row execute function public.set_updated_at();

drop trigger if exists set_video_jobs_updated_at on public.video_jobs;
create trigger set_video_jobs_updated_at
  before update on public.video_jobs
  for each row execute function public.set_updated_at();

drop trigger if exists set_recommendations_updated_at on public.recommendations;
create trigger set_recommendations_updated_at
  before update on public.recommendations
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 3. ROW LEVEL SECURITY
-- ============================================================================

alter table public.reminiscence_sessions enable row level security;
alter table public.session_activities enable row level security;
alter table public.conversation_turns enable row level security;
alter table public.caregiver_observations enable row level security;
alter table public.video_jobs enable row level security;
alter table public.recommendations enable row level security;
alter table public.notifications enable row level security;

-- reminiscence_sessions
drop policy if exists sessions_select_access on public.reminiscence_sessions;
create policy sessions_select_access on public.reminiscence_sessions
  for select to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists sessions_insert_access on public.reminiscence_sessions;
create policy sessions_insert_access on public.reminiscence_sessions
  for insert to authenticated
  with check (public.has_patient_access(patient_id) and created_by = auth.uid());

drop policy if exists sessions_update_access on public.reminiscence_sessions;
create policy sessions_update_access on public.reminiscence_sessions
  for update to authenticated
  using (public.has_patient_access(patient_id))
  with check (public.has_patient_access(patient_id));

-- session_activities
drop policy if exists activities_select_access on public.session_activities;
create policy activities_select_access on public.session_activities
  for select to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists activities_insert_access on public.session_activities;
create policy activities_insert_access on public.session_activities
  for insert to authenticated
  with check (public.has_patient_access(patient_id));

-- conversation_turns
drop policy if exists turns_select_access on public.conversation_turns;
create policy turns_select_access on public.conversation_turns
  for select to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists turns_insert_access on public.conversation_turns;
create policy turns_insert_access on public.conversation_turns
  for insert to authenticated
  with check (public.has_patient_access(patient_id));

-- caregiver_observations
drop policy if exists observations_select_access on public.caregiver_observations;
create policy observations_select_access on public.caregiver_observations
  for select to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists observations_insert_access on public.caregiver_observations;
create policy observations_insert_access on public.caregiver_observations
  for insert to authenticated
  with check (public.has_patient_access(patient_id) and author_id = auth.uid());

drop policy if exists observations_delete_owner on public.caregiver_observations;
create policy observations_delete_owner on public.caregiver_observations
  for delete to authenticated
  using (author_id = auth.uid() or public.is_patient_owner(patient_id));

-- video_jobs
drop policy if exists video_jobs_select_access on public.video_jobs;
create policy video_jobs_select_access on public.video_jobs
  for select to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists video_jobs_insert_access on public.video_jobs;
create policy video_jobs_insert_access on public.video_jobs
  for insert to authenticated
  with check (public.has_patient_access(patient_id) and created_by = auth.uid());

drop policy if exists video_jobs_update_owner on public.video_jobs;
create policy video_jobs_update_owner on public.video_jobs
  for update to authenticated
  using (public.is_patient_owner(patient_id))
  with check (public.is_patient_owner(patient_id));

-- recommendations
drop policy if exists recommendations_select_access on public.recommendations;
create policy recommendations_select_access on public.recommendations
  for select to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists recommendations_insert_access on public.recommendations;
create policy recommendations_insert_access on public.recommendations
  for insert to authenticated
  with check (public.has_patient_access(patient_id));

drop policy if exists recommendations_update_access on public.recommendations;
create policy recommendations_update_access on public.recommendations
  for update to authenticated
  using (public.has_patient_access(patient_id))
  with check (public.has_patient_access(patient_id));

-- notifications
drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (caregiver_id = auth.uid());

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (caregiver_id = auth.uid())
  with check (caregiver_id = auth.uid());

-- ============================================================================
-- 4. PRIVATE STORAGE BUCKETS (voice-recordings & generated-video)
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'voice-recordings',
  'voice-recordings',
  false,
  52428800,
  array['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/ogg']
)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'generated-video',
  'generated-video',
  false,
  52428800,
  array['video/mp4', 'video/webm']
)
on conflict (id) do nothing;

drop policy if exists voice_recordings_select_access on storage.objects;
create policy voice_recordings_select_access on storage.objects
  for select to authenticated
  using (
    bucket_id = 'voice-recordings'
    and split_part(name, '/', 1) = 'patient'
    and public.has_patient_access(split_part(name, '/', 2)::uuid)
  );

drop policy if exists generated_video_select_access on storage.objects;
create policy generated_video_select_access on storage.objects
  for select to authenticated
  using (
    bucket_id = 'generated-video'
    and split_part(name, '/', 1) = 'patient'
    and public.has_patient_access(split_part(name, '/', 2)::uuid)
  );

commit;
