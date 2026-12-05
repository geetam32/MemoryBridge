-- Migration 007: Memora AI Patient Panel Extensions
-- Adds family_members recognition album table and caregiver_assistance_requests table.
-- Preserves all existing tables, records, and RLS policies.

begin;

-- 1. Family Members (caregiver-controlled recognition album)
create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  preferred_name text not null check (char_length(trim(preferred_name)) between 1 and 120),
  relationship text not null check (char_length(trim(relationship)) between 1 and 120),
  introduction text not null default '',
  photo_bucket text,
  photo_path text,
  voice_bucket text,
  voice_path text,
  contact_phone text,
  contact_label text,
  is_visible boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_family_members_patient_visible
  on public.family_members (patient_id, is_visible, sort_order);

drop trigger if exists set_family_members_updated_at on public.family_members;
create trigger set_family_members_updated_at
  before update on public.family_members
  for each row execute function public.set_updated_at();

alter table public.family_members enable row level security;

drop policy if exists "family_members_select_access" on public.family_members;
create policy "family_members_select_access"
  on public.family_members
  for select
  to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists "family_members_insert_access" on public.family_members;
create policy "family_members_insert_access"
  on public.family_members
  for insert
  to authenticated
  with check (public.has_patient_access(patient_id));

drop policy if exists "family_members_update_access" on public.family_members;
create policy "family_members_update_access"
  on public.family_members
  for update
  to authenticated
  using (public.has_patient_access(patient_id))
  with check (public.has_patient_access(patient_id));

drop policy if exists "family_members_delete_access" on public.family_members;
create policy "family_members_delete_access"
  on public.family_members
  for delete
  to authenticated
  using (public.has_patient_access(patient_id));

-- 2. Caregiver Assistance Requests (honest help logging)
create table if not exists public.caregiver_assistance_requests (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  session_id uuid references public.reminiscence_sessions(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'acknowledged', 'resolved')),
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_caregiver_assistance_patient
  on public.caregiver_assistance_requests (patient_id, created_at desc);

alter table public.caregiver_assistance_requests enable row level security;

drop policy if exists "caregiver_assistance_select_access" on public.caregiver_assistance_requests;
create policy "caregiver_assistance_select_access"
  on public.caregiver_assistance_requests
  for select
  to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists "caregiver_assistance_insert_access" on public.caregiver_assistance_requests;
create policy "caregiver_assistance_insert_access"
  on public.caregiver_assistance_requests
  for insert
  to authenticated
  with check (public.has_patient_access(patient_id));

drop policy if exists "caregiver_assistance_update_access" on public.caregiver_assistance_requests;
create policy "caregiver_assistance_update_access"
  on public.caregiver_assistance_requests
  for update
  to authenticated
  using (public.has_patient_access(patient_id))
  with check (public.has_patient_access(patient_id));

commit;
