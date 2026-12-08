-- Access is mediated by the API after caregiver or session authorization.
create table public.everyday_entries (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  kind text not null check (kind in ('object','event','handover','routine','cover','appointment','preference')),
  title text not null,
  detail text not null default '',
  aliases text not null default '',
  memory_id uuid references public.memories(id) on delete set null,
  author_id uuid not null references auth.users(id),
  author_name text not null,
  accepted_by uuid references auth.users(id),
  accepted_name text,
  created_at timestamptz not null default now()
);
create index everyday_patient_kind_time on public.everyday_entries(patient_id,kind,created_at desc);
alter table public.everyday_entries enable row level security;
revoke all on public.everyday_entries from public, anon, authenticated;
grant select,insert,update,delete on public.everyday_entries to service_role;
