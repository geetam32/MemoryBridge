-- Phase 1: Authentication profiles, patient profiles, and caregiver access control.
-- Apply in Supabase SQL Editor or via `supabase db push`.

-- 1. Shared updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Tables
create table if not exists public.caregiver_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(trim(display_name)) > 0),
  preferred_language text not null default 'en' check (preferred_language in ('en', 'te', 'mixed')),
  accessibility_preferences jsonb not null default '{}'::jsonb,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.caregiver_patient_access (
  id uuid primary key default gen_random_uuid(),
  caregiver_id uuid not null references auth.users(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  role text not null check (role in ('owner', 'family')),
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (caregiver_id, patient_id)
);

-- Indexes on foreign keys
create index if not exists idx_caregiver_patient_access_caregiver_id
  on public.caregiver_patient_access (caregiver_id);

create index if not exists idx_caregiver_patient_access_patient_id
  on public.caregiver_patient_access (patient_id);

-- 3. updated_at triggers on all tables
drop trigger if exists set_caregiver_profiles_updated_at on public.caregiver_profiles;
create trigger set_caregiver_profiles_updated_at
  before update on public.caregiver_profiles
  for each row execute function public.set_updated_at();

drop trigger if exists set_patients_updated_at on public.patients;
create trigger set_patients_updated_at
  before update on public.patients
  for each row execute function public.set_updated_at();

drop trigger if exists set_caregiver_patient_access_updated_at on public.caregiver_patient_access;
create trigger set_caregiver_patient_access_updated_at
  before update on public.caregiver_patient_access
  for each row execute function public.set_updated_at();

-- 4. SECURITY DEFINER helper functions (fixed search_path, avoids RLS recursion)
create or replace function public.has_patient_access(p_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.caregiver_patient_access
    where patient_id = p_patient_id
      and caregiver_id = auth.uid()
      and status = 'active'
  );
$$;

create or replace function public.is_patient_owner(p_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.caregiver_patient_access
    where patient_id = p_patient_id
      and caregiver_id = auth.uid()
      and role = 'owner'
      and status = 'active'
  );
$$;

-- 5. Lifecycle triggers (SECURITY DEFINER with fixed search_path)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.caregiver_profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_new_patient()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.caregiver_patient_access (caregiver_id, patient_id, role, status)
  values (new.created_by, new.id, 'owner', 'active')
  on conflict (caregiver_id, patient_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_patient_created on public.patients;
create trigger on_patient_created
  after insert on public.patients
  for each row execute function public.handle_new_patient();

-- 6. Row Level Security (RLS)
alter table public.caregiver_profiles enable row level security;
alter table public.patients enable row level security;
alter table public.caregiver_patient_access enable row level security;

-- caregiver_profiles policies
drop policy if exists "caregiver_profiles_select_own" on public.caregiver_profiles;
create policy "caregiver_profiles_select_own"
  on public.caregiver_profiles
  for select
  to authenticated
  using (id = auth.uid());

drop policy if exists "caregiver_profiles_update_own" on public.caregiver_profiles;
create policy "caregiver_profiles_update_own"
  on public.caregiver_profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- patients policies
drop policy if exists "patients_select_authorised" on public.patients;
create policy "patients_select_authorised"
  on public.patients
  for select
  to authenticated
  using (public.has_patient_access(id));

drop policy if exists "patients_insert_own" on public.patients;
create policy "patients_insert_own"
  on public.patients
  for insert
  to authenticated
  with check (created_by = auth.uid());

drop policy if exists "patients_update_authorised" on public.patients;
create policy "patients_update_authorised"
  on public.patients
  for update
  to authenticated
  using (public.has_patient_access(id))
  with check (public.has_patient_access(id));

drop policy if exists "patients_delete_owner" on public.patients;
create policy "patients_delete_owner"
  on public.patients
  for delete
  to authenticated
  using (public.is_patient_owner(id));

-- caregiver_patient_access policies (uses is_patient_owner to prevent RLS recursion)
drop policy if exists "access_select_own_or_owner" on public.caregiver_patient_access;
create policy "access_select_own_or_owner"
  on public.caregiver_patient_access
  for select
  to authenticated
  using (
    caregiver_id = auth.uid()
    or public.is_patient_owner(patient_id)
  );

drop policy if exists "access_insert_owner" on public.caregiver_patient_access;
create policy "access_insert_owner"
  on public.caregiver_patient_access
  for insert
  to authenticated
  with check (public.is_patient_owner(patient_id));

drop policy if exists "access_update_owner" on public.caregiver_patient_access;
create policy "access_update_owner"
  on public.caregiver_patient_access
  for update
  to authenticated
  using (public.is_patient_owner(patient_id))
  with check (public.is_patient_owner(patient_id));

drop policy if exists "access_delete_owner" on public.caregiver_patient_access;
create policy "access_delete_owner"
  on public.caregiver_patient_access
  for delete
  to authenticated
  using (public.is_patient_owner(patient_id));
