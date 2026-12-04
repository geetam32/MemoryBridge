-- Migration 006: Telugu Voice-Companion Backend
-- Adds speech cloud consent on patients, memory location/group_caption fields,
-- caregiver-approved memory_companion_answers, and revision-keyed companion_audio_cache.

begin;

-- 1. Cloud speech consent flag on patients
alter table public.patients
  add column if not exists speech_cloud_consent boolean not null default false,
  add column if not exists speech_consent_updated_at timestamptz;

-- 2. Optional approved location and group_caption on memories
alter table public.memories
  add column if not exists location_text text,
  add column if not exists group_caption text;

-- 3. Caregiver-approved answers & question aliases per memory
create table if not exists public.memory_companion_answers (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references public.memories(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  question_id text not null check (char_length(trim(question_id)) between 1 and 80),
  question_text text not null check (char_length(trim(question_text)) between 1 and 300),
  question_aliases text[] not null default '{}',
  answer_text text not null check (char_length(trim(answer_text)) between 1 and 2000),
  language text not null default 'te' check (language in ('en', 'te', 'mixed')),
  approved_recording_media_id uuid references public.memory_media(id) on delete set null,
  approval_status text not null default 'pending_review'
    check (approval_status in ('pending_review', 'approved', 'rejected')),
  answer_revision integer not null default 1 check (answer_revision >= 1),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (memory_id, question_id, language)
);

create index if not exists idx_memory_companion_answers_mem
  on public.memory_companion_answers (memory_id, approval_status);

alter table public.memory_companion_answers enable row level security;

drop policy if exists memory_companion_answers_select_access on public.memory_companion_answers;
create policy memory_companion_answers_select_access on public.memory_companion_answers
  for select to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists memory_companion_answers_insert_access on public.memory_companion_answers;
create policy memory_companion_answers_insert_access on public.memory_companion_answers
  for insert to authenticated
  with check (public.has_patient_access(patient_id));

drop policy if exists memory_companion_answers_update_owner on public.memory_companion_answers;
create policy memory_companion_answers_update_owner on public.memory_companion_answers
  for update to authenticated
  using (public.is_patient_owner(patient_id))
  with check (public.is_patient_owner(patient_id));

drop trigger if exists set_memory_companion_answers_updated_at on public.memory_companion_answers;
create trigger set_memory_companion_answers_updated_at
  before update on public.memory_companion_answers
  for each row execute function public.set_updated_at();

-- 4. Revision-keyed synthesized TTS audio cache in private voice-recordings bucket
create table if not exists public.companion_audio_cache (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  memory_id uuid not null references public.memories(id) on delete cascade,
  question_id text not null,
  answer_revision integer not null default 1 check (answer_revision >= 1),
  locale text not null default 'te-IN',
  voice_name text not null,
  content_hash text not null,
  storage_bucket text not null default 'voice-recordings'
    check (storage_bucket = 'voice-recordings'),
  storage_path text not null,
  mime_type text not null default 'audio/mpeg',
  created_at timestamptz not null default now(),
  unique (memory_id, question_id, answer_revision, locale, voice_name, content_hash)
);

create index if not exists idx_companion_audio_cache_lookup
  on public.companion_audio_cache (memory_id, question_id, answer_revision, locale, voice_name);

alter table public.companion_audio_cache enable row level security;

drop policy if exists companion_audio_cache_select_access on public.companion_audio_cache;
create policy companion_audio_cache_select_access on public.companion_audio_cache
  for select to authenticated
  using (public.has_patient_access(patient_id));

commit;
