-- Migration 010: Personalized Celebrations, Family Connection Permissions, and WebRTC Video Calling
-- Additive migration preserving all existing tables, records, and RLS policies.

begin;

-- 1. Extend family_members with verified contact info & granular connection permissions
alter table public.family_members
  add column if not exists contact_email text,
  add column if not exists contact_verified boolean not null default false,
  add column if not exists allow_video_call boolean not null default false,
  add column if not exists allow_voice_message boolean not null default true;

-- 2. Family Celebrations (birthdays, anniversaries, and custom milestones)
create table if not exists public.family_celebrations (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  event_type text not null check (event_type in ('birthday', 'anniversary', 'other')),
  custom_event_label text,
  person_name text not null check (char_length(trim(person_name)) between 1 and 120),
  relationship text not null check (char_length(trim(relationship)) between 1 and 120),
  event_date date not null,
  is_recurring_annual boolean not null default true,
  photo_bucket text,
  photo_path text,
  voice_bucket text,
  voice_path text,
  reminder_preference text not null default 'on_day_with_voice'
    check (reminder_preference in ('on_day_banner', 'on_day_with_voice', 'week_before_and_day', 'muted')),
  notes text not null default '',
  is_approved boolean not null default true,
  last_delivered_at timestamptz,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_family_celebrations_patient_approved
  on public.family_celebrations (patient_id, is_approved, event_date);

drop trigger if exists set_family_celebrations_updated_at on public.family_celebrations;
create trigger set_family_celebrations_updated_at
  before update on public.family_celebrations
  for each row execute function public.set_updated_at();

alter table public.family_celebrations enable row level security;

drop policy if exists "family_celebrations_select_access" on public.family_celebrations;
create policy "family_celebrations_select_access"
  on public.family_celebrations
  for select
  to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists "family_celebrations_insert_access" on public.family_celebrations;
create policy "family_celebrations_insert_access"
  on public.family_celebrations
  for insert
  to authenticated
  with check (public.has_patient_access(patient_id));

drop policy if exists "family_celebrations_update_access" on public.family_celebrations;
create policy "family_celebrations_update_access"
  on public.family_celebrations
  for update
  to authenticated
  using (public.has_patient_access(patient_id))
  with check (public.has_patient_access(patient_id));

drop policy if exists "family_celebrations_delete_access" on public.family_celebrations;
create policy "family_celebrations_delete_access"
  on public.family_celebrations
  for delete
  to authenticated
  using (public.has_patient_access(patient_id));

-- 3. Family Call Sessions (authorized one-tap video calling)
create table if not exists public.family_call_sessions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  family_member_id uuid not null references public.family_members(id) on delete cascade,
  session_id uuid references public.reminiscence_sessions(id) on delete set null,
  initiated_by text not null check (initiated_by in ('patient', 'caregiver')),
  status text not null default 'calling'
    check (status in ('calling', 'ringing', 'connected', 'declined', 'unavailable', 'ended', 'failed')),
  end_reason text,
  started_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_family_call_sessions_patient_status
  on public.family_call_sessions (patient_id, status, created_at desc);

create index if not exists idx_family_call_sessions_member
  on public.family_call_sessions (family_member_id);

drop trigger if exists set_family_call_sessions_updated_at on public.family_call_sessions;
create trigger set_family_call_sessions_updated_at
  before update on public.family_call_sessions
  for each row execute function public.set_updated_at();

alter table public.family_call_sessions enable row level security;

drop policy if exists "family_call_sessions_select_access" on public.family_call_sessions;
create policy "family_call_sessions_select_access"
  on public.family_call_sessions
  for select
  to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists "family_call_sessions_insert_access" on public.family_call_sessions;
create policy "family_call_sessions_insert_access"
  on public.family_call_sessions
  for insert
  to authenticated
  with check (public.has_patient_access(patient_id));

drop policy if exists "family_call_sessions_update_access" on public.family_call_sessions;
create policy "family_call_sessions_update_access"
  on public.family_call_sessions
  for update
  to authenticated
  using (public.has_patient_access(patient_id))
  with check (public.has_patient_access(patient_id));

-- 4. Family Call Signals (WebRTC SDP offer/answer & ICE candidates)
create table if not exists public.family_call_signals (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.family_call_sessions(id) on delete cascade,
  sender_role text not null check (sender_role in ('patient', 'caregiver')),
  signal_type text not null check (signal_type in ('offer', 'answer', 'ice_candidate', 'hangup', 'ringing')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_family_call_signals_call_created
  on public.family_call_signals (call_id, created_at asc);

alter table public.family_call_signals enable row level security;

drop policy if exists "family_call_signals_select_access" on public.family_call_signals;
create policy "family_call_signals_select_access"
  on public.family_call_signals
  for select
  to authenticated
  using (
    exists (
      select 1 from public.family_call_sessions c
      where c.id = call_id
        and public.has_patient_access(c.patient_id)
    )
  );

drop policy if exists "family_call_signals_insert_access" on public.family_call_signals;
create policy "family_call_signals_insert_access"
  on public.family_call_signals
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.family_call_sessions c
      where c.id = call_id
        and public.has_patient_access(c.patient_id)
    )
  );

commit;
