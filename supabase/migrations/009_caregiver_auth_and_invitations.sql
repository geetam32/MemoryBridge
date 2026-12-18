-- Task 04A (Additive Draft): Caregiver Profile Extensions, Granular Roles,
-- and Secure Patient Invitations.
-- Preserves all historical migrations (001-008) and existing 'owner'/'family' rows.
-- Apply in Supabase SQL Editor or via `supabase db push` ONLY after review approval.

begin;

-- 1. Extend caregiver_profiles with independent language, legal consent, and optional metadata
alter table public.caregiver_profiles
  add column if not exists preferred_language text not null default 'en'
    check (char_length(trim(preferred_language)) between 2 and 16),
  add column if not exists caregiver_type text,
  add column if not exists phone text,
  add column if not exists photo_url text,
  add column if not exists accepted_terms_version text,
  add column if not exists accepted_privacy_version text,
  add column if not exists terms_accepted_at timestamptz;

-- 2. Extend caregiver_patient_access role constraint (additive: keeps 'owner' and 'family')
alter table public.caregiver_patient_access
  drop constraint if exists caregiver_patient_access_role_check;

alter table public.caregiver_patient_access
  add constraint caregiver_patient_access_role_check
  check (role in ('owner', 'co_admin', 'care_provider', 'contributor', 'family'));

-- 3. SECURITY DEFINER helper for owner or co_admin checks
create or replace function public.is_patient_admin(p_patient_id uuid)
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
      and role in ('owner', 'co_admin')
      and status = 'active'
  );
$$;

-- 4. Update caregiver_patient_access policies so co_admin can view/manage non-owner access
drop policy if exists "access_select_own_or_owner" on public.caregiver_patient_access;
create policy "access_select_own_or_owner"
  on public.caregiver_patient_access
  for select
  to authenticated
  using (
    caregiver_id = auth.uid()
    or public.is_patient_admin(patient_id)
  );

-- 5. Secure Patient Invitations (stores only SHA-256 token_hash, never raw secret)
create table if not exists public.patient_invitations (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  invited_email text not null check (char_length(trim(invited_email)) between 5 and 254),
  role text not null check (role in ('co_admin', 'care_provider', 'contributor')),
  token_hash text not null unique check (char_length(token_hash) = 64),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'cancelled', 'expired')),
  expires_at timestamptz not null,
  invited_by uuid not null references auth.users(id) on delete cascade,
  accepted_by uuid references auth.users(id) on delete set null,
  accepted_at timestamptz,
  cancelled_by uuid references auth.users(id) on delete set null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_patient_invitations_patient_status
  on public.patient_invitations (patient_id, status, expires_at);

create index if not exists idx_patient_invitations_email_pending
  on public.patient_invitations (lower(invited_email), status)
  where status = 'pending';

drop trigger if exists set_patient_invitations_updated_at on public.patient_invitations;
create trigger set_patient_invitations_updated_at
  before update on public.patient_invitations
  for each row execute function public.set_updated_at();

alter table public.patient_invitations enable row level security;

drop policy if exists "invitations_select_admin_or_recipient" on public.patient_invitations;
create policy "invitations_select_admin_or_recipient"
  on public.patient_invitations
  for select
  to authenticated
  using (
    public.is_patient_admin(patient_id)
    or (
      status = 'pending'
      and lower(invited_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );

drop policy if exists "invitations_insert_admin" on public.patient_invitations;
create policy "invitations_insert_admin"
  on public.patient_invitations
  for insert
  to authenticated
  with check (public.is_patient_admin(patient_id));

drop policy if exists "invitations_update_admin" on public.patient_invitations;
create policy "invitations_update_admin"
  on public.patient_invitations
  for update
  to authenticated
  using (public.is_patient_admin(patient_id))
  with check (public.is_patient_admin(patient_id));

-- 6. Atomic, single-use invitation acceptance RPC
create or replace function public.accept_patient_invitation(
  p_token_hash text,
  p_accepting_user_id uuid,
  p_accepting_email text
)
returns public.caregiver_patient_access
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.patient_invitations;
  v_access public.caregiver_patient_access;
begin
  select *
  into v_inv
  from public.patient_invitations
  where token_hash = p_token_hash
  for update;

  if not found then
    raise exception 'INVITATION_NOT_FOUND';
  end if;

  if v_inv.status <> 'pending' then
    raise exception 'INVITATION_NOT_PENDING:%', v_inv.status;
  end if;

  if v_inv.expires_at <= now() then
    update public.patient_invitations
    set status = 'expired', updated_at = now()
    where id = v_inv.id;
    raise exception 'INVITATION_EXPIRED';
  end if;

  if lower(trim(v_inv.invited_email)) <> lower(trim(p_accepting_email)) then
    raise exception 'INVITATION_EMAIL_MISMATCH';
  end if;

  update public.patient_invitations
  set
    status = 'accepted',
    accepted_by = p_accepting_user_id,
    accepted_at = now(),
    updated_at = now()
  where id = v_inv.id;

  insert into public.caregiver_patient_access (caregiver_id, patient_id, role, status)
  values (p_accepting_user_id, v_inv.patient_id, v_inv.role, 'active')
  on conflict (caregiver_id, patient_id)
  do update set
    role = case
      when public.caregiver_patient_access.role = 'owner' then 'owner'
      else excluded.role
    end,
    status = 'active',
    updated_at = now()
  returning * into v_access;

  return v_access;
end;
$$;

revoke all on function public.accept_patient_invitation(text, uuid, text) from public, anon, authenticated;
grant execute on function public.accept_patient_invitation(text, uuid, text) to service_role;

commit;
