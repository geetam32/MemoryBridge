-- Migration 011: Voice-Based Photo and Memory Navigation Metadata & Event Audit
-- Additive, non-destructive migration that preserves all existing tables and patient records.
-- Depends on 001_auth_and_patients.sql and 004_sessions_videos_insights_notifications.sql.

begin;

-- 1. Optional structured intent tracking on existing conversation_turns
alter table public.conversation_turns
  add column if not exists intent text,
  add column if not exists intent_params jsonb not null default '{}'::jsonb;

-- 2. Structured audit log for patient voice navigation commands
create table if not exists public.voice_navigation_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.reminiscence_sessions(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  language text not null default 'en' check (language in ('en', 'te', 'mixed')),
  transcript text not null default '',
  intent text not null,
  params_json jsonb not null default '{}'::jsonb,
  execution_status text not null default 'executed'
    check (execution_status in ('executed', 'ambiguous', 'not_found', 'consent_required', 'confirmation_required', 'unsupported')),
  matched_memory_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_voice_nav_events_session
  on public.voice_navigation_events (session_id, created_at desc);

create index if not exists idx_voice_nav_events_patient
  on public.voice_navigation_events (patient_id, created_at desc);

alter table public.voice_navigation_events enable row level security;

drop policy if exists "voice_navigation_events_select_access" on public.voice_navigation_events;
create policy "voice_navigation_events_select_access"
  on public.voice_navigation_events
  for select
  to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists "voice_navigation_events_insert_access" on public.voice_navigation_events;
create policy "voice_navigation_events_insert_access"
  on public.voice_navigation_events
  for insert
  to authenticated
  with check (public.has_patient_access(patient_id));

commit;
