-- Phase 2: Personal Memory Library, Multi-Asset Media, AI Suggestions,
-- Immutable Approval Audit Logs, Collections, and Private Storage Buckets.
-- Depends on Phase 1 (001_auth_and_patients.sql):
--   public.patients, public.set_updated_at(),
--   public.has_patient_access(uuid), public.is_patient_owner(uuid).

begin;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- 1.1 memories: logical memory container & patient-facing approval state
create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 160),
  caption text check (caption is null or char_length(caption) <= 2000),
  story_text text,
  category text not null default 'Family'
    check (category in ('Family', 'Celebration', 'Travel', 'Daily life')),
  event_date date,
  people_notes text,
  language text not null default 'en'
    check (language in ('en', 'te', 'mixed')),
  approval_status text not null default 'pending_review'
    check (approval_status in ('pending_review', 'approved', 'rejected')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_memories_id_patient unique (id, patient_id)
);

create index if not exists idx_memories_patient_approval
  on public.memories (patient_id, approval_status);

create index if not exists idx_memories_patient_category
  on public.memories (patient_id, category);

-- 1.2 memory_media: 1-to-many media assets per memory + independent thumbnail lifecycle
create table if not exists public.memory_media (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null,
  patient_id uuid not null,
  media_type text not null
    check (media_type in ('image', 'video', 'audio')),
  storage_bucket text not null default 'memory-originals'
    check (storage_bucket in ('memory-originals')),
  storage_path text not null unique
    check (char_length(trim(storage_path)) > 0),
  thumbnail_status text not null
    check (thumbnail_status in ('not_applicable', 'pending', 'ready', 'failed')),
  thumbnail_bucket text
    check (thumbnail_bucket is null or thumbnail_bucket = 'memory-thumbnails'),
  thumbnail_path text,
  original_filename text not null
    check (char_length(trim(original_filename)) > 0),
  mime_type text not null
    check (char_length(trim(mime_type)) > 0),
  file_size_bytes bigint not null
    check (file_size_bytes > 0 and file_size_bytes <= 52428800),
  upload_status text not null default 'pending'
    check (upload_status in ('pending', 'verifying', 'uploaded', 'failed')),
  verifying_started_at timestamptz,
  alt_text text,
  sort_order integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_memory_media_memory_patient
    foreign key (memory_id, patient_id)
    references public.memories(id, patient_id)
    on delete cascade,
  constraint uq_memory_media_id_memory_patient
    unique (id, memory_id, patient_id),
  constraint chk_memory_media_thumb_by_type
    check (
      (media_type = 'audio' and thumbnail_status = 'not_applicable')
      or (media_type in ('image', 'video') and thumbnail_status in ('pending', 'ready', 'failed'))
    ),
  constraint chk_memory_media_thumb_path_coupling
    check (
      (
        thumbnail_status = 'ready'
        and thumbnail_bucket = 'memory-thumbnails'
        and thumbnail_path is not null
        and char_length(trim(thumbnail_path)) > 0
      )
      or (
        thumbnail_status in ('not_applicable', 'pending', 'failed')
        and thumbnail_bucket is null
        and thumbnail_path is null
      )
    )
);

create unique index if not exists idx_memory_media_thumbnail_path_unique
  on public.memory_media (thumbnail_path)
  where thumbnail_path is not null;

create index if not exists idx_memory_media_memory_order
  on public.memory_media (memory_id, sort_order);

create index if not exists idx_memory_media_pending_cleanup
  on public.memory_media (upload_status, created_at)
  where upload_status in ('pending', 'verifying');

-- 1.3 memory_ai_suggestions: independent AI suggestions per memory / optional media asset
create table if not exists public.memory_ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null,
  patient_id uuid not null,
  media_id uuid,
  provider text not null default 'gemini',
  model text not null check (char_length(trim(model)) > 0),
  suggestion_type text not null default 'metadata_bundle'
    check (suggestion_type in ('title', 'caption', 'category', 'event_date', 'metadata_bundle')),
  suggestion_json jsonb not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_suggestions_memory_patient
    foreign key (memory_id, patient_id)
    references public.memories(id, patient_id)
    on delete cascade,
  constraint fk_suggestions_media_memory_patient
    foreign key (media_id, memory_id, patient_id)
    references public.memory_media(id, memory_id, patient_id)
    on delete set null (media_id),
  constraint uq_suggestions_id_memory_patient
    unique (id, memory_id, patient_id)
);

create index if not exists idx_memory_ai_suggestions_memory_id
  on public.memory_ai_suggestions (memory_id);

create index if not exists idx_memory_ai_suggestions_patient_status
  on public.memory_ai_suggestions (patient_id, status);

-- 1.4 approval_audit_logs: immutable append-only audit trail
--     Uses immutable UUID snapshot columns validated at INSERT time instead of
--     ON DELETE SET NULL foreign keys, so parent deletions never conflict with
--     the append-only immutability trigger.
create table if not exists public.approval_audit_logs (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null,
  memory_id uuid not null,
  suggestion_id uuid,
  target_type text not null
    check (target_type in ('memory', 'suggestion')),
  target_id uuid not null,
  actor_type text not null
    check (actor_type in ('caregiver', 'system')),
  actor_id uuid,
  actor_label text not null
    check (char_length(trim(actor_label)) > 0),
  action text not null
    check (
      action in (
        'approve_suggestion',
        'edit_and_approve_suggestion',
        'reject_suggestion',
        'bulk_approve_suggestions',
        'bulk_reject_suggestions',
        'approve_memory',
        'reject_memory',
        'unpublish_memory'
      )
    ),
  previous_status text not null
    check (char_length(trim(previous_status)) > 0),
  new_status text not null
    check (char_length(trim(new_status)) > 0),
  batch_id uuid,
  changes_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint chk_audit_target_memory_no_suggestion
    check (target_type <> 'memory' or suggestion_id is null),
  constraint chk_audit_actor_system_no_id
    check (actor_type <> 'system' or actor_id is null)
);

create index if not exists idx_audit_patient_created
  on public.approval_audit_logs (patient_id, created_at desc);

create index if not exists idx_audit_target
  on public.approval_audit_logs (target_type, target_id, created_at desc);

create index if not exists idx_audit_batch
  on public.approval_audit_logs (batch_id)
  where batch_id is not null;

-- 1.5 memory_collections: themed groupings of memories
create table if not exists public.memory_collections (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 160),
  description text,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_memory_collections_id_patient unique (id, patient_id)
);

create index if not exists idx_memory_collections_patient_id
  on public.memory_collections (patient_id);

-- 1.6 collection_items: ordered many-to-many link within the same patient
create table if not exists public.collection_items (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null,
  memory_id uuid not null,
  patient_id uuid not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint uq_collection_items_collection_memory unique (collection_id, memory_id),
  constraint fk_collection_items_collection_patient
    foreign key (collection_id, patient_id)
    references public.memory_collections(id, patient_id)
    on delete cascade,
  constraint fk_collection_items_memory_patient
    foreign key (memory_id, patient_id)
    references public.memories(id, patient_id)
    on delete cascade
);

create index if not exists idx_collection_items_collection_order
  on public.collection_items (collection_id, sort_order);

-- ============================================================================
-- 2. TRIGGERS & FUNCTIONS
-- ============================================================================

-- 2.1 updated_at triggers reusing Phase 1 set_updated_at()
drop trigger if exists set_memories_updated_at on public.memories;
create trigger set_memories_updated_at
  before update on public.memories
  for each row execute function public.set_updated_at();

drop trigger if exists set_memory_media_updated_at on public.memory_media;
create trigger set_memory_media_updated_at
  before update on public.memory_media
  for each row execute function public.set_updated_at();

drop trigger if exists set_memory_ai_suggestions_updated_at on public.memory_ai_suggestions;
create trigger set_memory_ai_suggestions_updated_at
  before update on public.memory_ai_suggestions
  for each row execute function public.set_updated_at();

drop trigger if exists set_memory_collections_updated_at on public.memory_collections;
create trigger set_memory_collections_updated_at
  before update on public.memory_collections
  for each row execute function public.set_updated_at();

-- 2.2 Owner-only guard for memory publishing / approval_status transitions
--     when invoked directly via authenticated PostgREST session.
create or replace function public.enforce_memory_approval_owner_only()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.approval_status is distinct from old.approval_status then
    if auth.uid() is not null and not public.is_patient_owner(new.patient_id) then
      raise exception 'Only a patient owner can change memory approval_status.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_memories_owner_approval on public.memories;
create trigger trg_memories_owner_approval
  before update on public.memories
  for each row execute function public.enforce_memory_approval_owner_only();

-- 2.3 Insert-time referential & relationship integrity for approval_audit_logs.
--     Validates exact same-patient hierarchy at INSERT time without mutable
--     ON DELETE SET NULL foreign keys that would conflict with immutability.
create or replace function public.validate_approval_audit_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.patients p where p.id = new.patient_id
  ) then
    raise exception 'Audit patient_id % does not exist.', new.patient_id;
  end if;

  if not exists (
    select 1 from public.memories m
    where m.id = new.memory_id and m.patient_id = new.patient_id
  ) then
    raise exception 'Audit memory_id % does not belong to patient_id %.', new.memory_id, new.patient_id;
  end if;

  if new.target_type = 'memory' and new.target_id <> new.memory_id then
    raise exception 'Audit target_id must match memory_id when target_type is memory.';
  end if;

  if new.target_type = 'suggestion' then
    if new.suggestion_id is null then
      raise exception 'suggestion_id is required on insert when target_type is suggestion.';
    end if;
    if new.target_id <> new.suggestion_id then
      raise exception 'Audit target_id must match suggestion_id when target_type is suggestion.';
    end if;
    if not exists (
      select 1 from public.memory_ai_suggestions s
      where s.id = new.suggestion_id
        and s.memory_id = new.memory_id
        and s.patient_id = new.patient_id
    ) then
      raise exception 'Audit suggestion_id % does not belong to memory_id % and patient_id %.',
        new.suggestion_id, new.memory_id, new.patient_id;
    end if;
  end if;

  if new.actor_type = 'caregiver' then
    if new.actor_id is null then
      raise exception 'actor_id is required on insert when actor_type is caregiver.';
    end if;
    if not exists (
      select 1 from auth.users u where u.id = new.actor_id
    ) then
      raise exception 'Audit actor_id % does not exist.', new.actor_id;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_approval_audit_validate_insert on public.approval_audit_logs;
create trigger trg_approval_audit_validate_insert
  before insert on public.approval_audit_logs
  for each row execute function public.validate_approval_audit_insert();

-- 2.4 Append-only immutability trigger (blocks UPDATE/DELETE even by service_role)
create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'approval_audit_logs is append-only; UPDATE and DELETE are prohibited.';
end;
$$;

drop trigger if exists trg_approval_audit_immutable on public.approval_audit_logs;
create trigger trg_approval_audit_immutable
  before update or delete on public.approval_audit_logs
  for each row execute function public.prevent_audit_log_mutation();

-- 2.5 Safe UUID parsing helper for storage object paths (prevents 22P02 cast errors
--     regardless of PostgreSQL predicate evaluation order)
create or replace function public.try_parse_uuid(p_value text)
returns uuid
language plpgsql
immutable
strict
set search_path = public
as $$
begin
  return p_value::uuid;
exception
  when invalid_text_representation then
    return null;
end;
$$;

create or replace function public.storage_object_patient_id(p_name text)
returns uuid
language sql
immutable
strict
set search_path = public, storage
as $$
  select case
    when (storage.foldername(p_name))[1] = 'patient'
      then public.try_parse_uuid((storage.foldername(p_name))[2])
    else null
  end;
$$;

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS) & PRIVILEGES
-- ============================================================================

alter table public.memories enable row level security;
alter table public.memory_media enable row level security;
alter table public.memory_ai_suggestions enable row level security;
alter table public.approval_audit_logs enable row level security;
alter table public.memory_collections enable row level security;
alter table public.collection_items enable row level security;

-- 3.1 memories policies
drop policy if exists "memories_select_authorised" on public.memories;
create policy "memories_select_authorised"
  on public.memories
  for select
  to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists "memories_insert_authorised" on public.memories;
create policy "memories_insert_authorised"
  on public.memories
  for insert
  to authenticated
  with check (
    public.has_patient_access(patient_id)
    and created_by = auth.uid()
    and approval_status = 'pending_review'
    and approved_by is null
    and approved_at is null
  );

drop policy if exists "memories_update_authorised" on public.memories;
create policy "memories_update_authorised"
  on public.memories
  for update
  to authenticated
  using (
    public.has_patient_access(patient_id)
    and approval_status = 'pending_review'
  )
  with check (
    public.has_patient_access(patient_id)
    and approval_status = 'pending_review'
  );

-- Direct client DELETE is revoked; memory deletion must go through FastAPI (service_role)
-- with require_patient_owner so Storage objects are removed before database records.
revoke delete on public.memories from anon, authenticated;
drop policy if exists "memories_delete_owner" on public.memories;

-- Restrict direct authenticated updates to caregiver-editable draft fields only;
-- approval_status, approved_by, approved_at, and ownership metadata are controlled
-- exclusively by FastAPI (service_role) so approval_audit_logs is always updated atomically.
revoke update on public.memories from authenticated;
grant update (
  title,
  caption,
  story_text,
  category,
  event_date,
  people_notes,
  language
) on public.memories to authenticated;

-- 3.2 memory_media policies
-- Direct client INSERT is revoked; media rows are created exclusively by FastAPI (service_role)
-- during /upload-intent so paths, buckets, and initial upload/thumbnail states are server-controlled.
revoke insert on public.memory_media from anon, authenticated;
drop policy if exists "memory_media_insert_authorised" on public.memory_media;

drop policy if exists "memory_media_select_authorised" on public.memory_media;
create policy "memory_media_select_authorised"
  on public.memory_media
  for select
  to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists "memory_media_update_authorised" on public.memory_media;
create policy "memory_media_update_authorised"
  on public.memory_media
  for update
  to authenticated
  using (
    public.has_patient_access(patient_id)
    and exists (
      select 1
      from public.memories m
      where m.id = memory_id
        and m.patient_id = memory_media.patient_id
        and m.approval_status = 'pending_review'
    )
  )
  with check (
    public.has_patient_access(patient_id)
    and exists (
      select 1
      from public.memories m
      where m.id = memory_id
        and m.patient_id = memory_media.patient_id
        and m.approval_status = 'pending_review'
    )
  );

-- Direct client DELETE is revoked; media deletion must go through FastAPI (service_role)
-- with require_patient_owner so Storage objects are removed before database records.
revoke delete on public.memory_media from anon, authenticated;
drop policy if exists "memory_media_delete_owner" on public.memory_media;

-- Caregivers cannot directly alter storage paths, buckets, verified MIME/size,
-- upload_status, thumbnail_status, or parent/patient IDs.
revoke update on public.memory_media from authenticated;
grant update (alt_text, sort_order) on public.memory_media to authenticated;

-- 3.3 memory_ai_suggestions policies
-- Direct client INSERT is revoked; AI suggestion rows are created exclusively by FastAPI (service_role)
-- via the Memory Curator agent.
revoke insert on public.memory_ai_suggestions from anon, authenticated;
drop policy if exists "suggestions_insert_authorised" on public.memory_ai_suggestions;

drop policy if exists "suggestions_select_authorised" on public.memory_ai_suggestions;
create policy "suggestions_select_authorised"
  on public.memory_ai_suggestions
  for select
  to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists "suggestions_update_authorised" on public.memory_ai_suggestions;
create policy "suggestions_update_authorised"
  on public.memory_ai_suggestions
  for update
  to authenticated
  using (public.has_patient_access(patient_id))
  with check (public.has_patient_access(patient_id));

drop policy if exists "suggestions_delete_owner" on public.memory_ai_suggestions;
create policy "suggestions_delete_owner"
  on public.memory_ai_suggestions
  for delete
  to authenticated
  using (public.is_patient_owner(patient_id));

-- Suggestion review status, reviewer metadata, version, and AI payload are
-- managed through FastAPI (service_role) so audit logs are always recorded.
revoke update on public.memory_ai_suggestions from authenticated;
grant update (review_note) on public.memory_ai_suggestions to authenticated;

-- 3.4 approval_audit_logs policies & privilege hardening
revoke update, delete, truncate on public.approval_audit_logs from anon, authenticated, service_role;
revoke insert on public.approval_audit_logs from anon, authenticated;

drop policy if exists "audit_logs_select_authorised" on public.approval_audit_logs;
create policy "audit_logs_select_authorised"
  on public.approval_audit_logs
  for select
  to authenticated
  using (public.has_patient_access(patient_id));

-- 3.5 memory_collections policies
drop policy if exists "collections_select_authorised" on public.memory_collections;
create policy "collections_select_authorised"
  on public.memory_collections
  for select
  to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists "collections_insert_authorised" on public.memory_collections;
create policy "collections_insert_authorised"
  on public.memory_collections
  for insert
  to authenticated
  with check (
    public.has_patient_access(patient_id)
    and created_by = auth.uid()
  );

drop policy if exists "collections_update_authorised" on public.memory_collections;
create policy "collections_update_authorised"
  on public.memory_collections
  for update
  to authenticated
  using (public.has_patient_access(patient_id))
  with check (public.has_patient_access(patient_id));

drop policy if exists "collections_delete_owner" on public.memory_collections;
create policy "collections_delete_owner"
  on public.memory_collections
  for delete
  to authenticated
  using (public.is_patient_owner(patient_id));

revoke update on public.memory_collections from authenticated;
grant update (title, description) on public.memory_collections to authenticated;

-- 3.6 collection_items policies (owner & family can add/edit/remove items)
drop policy if exists "collection_items_select_authorised" on public.collection_items;
create policy "collection_items_select_authorised"
  on public.collection_items
  for select
  to authenticated
  using (public.has_patient_access(patient_id));

drop policy if exists "collection_items_insert_authorised" on public.collection_items;
create policy "collection_items_insert_authorised"
  on public.collection_items
  for insert
  to authenticated
  with check (public.has_patient_access(patient_id));

drop policy if exists "collection_items_update_authorised" on public.collection_items;
create policy "collection_items_update_authorised"
  on public.collection_items
  for update
  to authenticated
  using (public.has_patient_access(patient_id))
  with check (public.has_patient_access(patient_id));

drop policy if exists "collection_items_delete_authorised" on public.collection_items;
create policy "collection_items_delete_authorised"
  on public.collection_items
  for delete
  to authenticated
  using (public.has_patient_access(patient_id));

revoke update on public.collection_items from authenticated;
grant update (sort_order) on public.collection_items to authenticated;

-- ============================================================================
-- 4. PRIVATE SUPABASE STORAGE BUCKETS & OBJECT POLICIES
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'memory-originals',
    'memory-originals',
    false,
    52428800,
    array[
      'image/jpeg',
      'image/png',
      'image/webp',
      'audio/mpeg',
      'audio/wav',
      'audio/ogg',
      'audio/mp4',
      'audio/webm',
      'video/mp4',
      'video/webm',
      'video/quicktime'
    ]
  ),
  (
    'memory-thumbnails',
    'memory-thumbnails',
    false,
    2097152,
    array['image/webp']
  )
on conflict (id) do nothing;

-- Storage path convention:
--   patient/{patient_id}/memories/{memory_id}/{media_id}/original.{ext}
--   patient/{patient_id}/memories/{memory_id}/{media_id}/thumb.webp
-- Uses public.storage_object_patient_id(name) for safe UUID parsing.
-- No authenticated INSERT, UPDATE, or DELETE policy is granted:
--   - Uploads occur exclusively via backend-issued short-lived signed upload URLs (upsert=false).
--   - Overwrites are blocked.
--   - Deletions occur exclusively through FastAPI (service_role) after require_patient_owner.

drop policy if exists "memory_storage_select_authorised" on storage.objects;
create policy "memory_storage_select_authorised"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in ('memory-originals', 'memory-thumbnails')
    and public.storage_object_patient_id(name) is not null
    and public.has_patient_access(public.storage_object_patient_id(name))
  );

-- Explicitly drop any direct authenticated INSERT, UPDATE, or DELETE policies
drop policy if exists "memory_storage_insert_authorised" on storage.objects;
drop policy if exists "memory_storage_update_authorised" on storage.objects;
drop policy if exists "memory_storage_delete_owner" on storage.objects;

commit;
