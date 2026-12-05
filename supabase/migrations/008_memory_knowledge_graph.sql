-- Phase: Memora AI Memory Knowledge Graph & Intelligence Engine
-- Creates pgvector extension, 7 patient-scoped knowledge graph tables,
-- composite same-patient foreign keys, full-text & vector indexes, RLS policies,
-- updated_at triggers, and semantic vector search RPC.
-- Depends on 001_auth_and_patients.sql and 002_memories_media_and_approvals.sql.

begin;

-- 1. Enable pgvector for semantic embeddings
create extension if not exists vector;

-- ============================================================================
-- 2. TABLES
-- ============================================================================

-- 2.1 memory_graph_nodes
create table if not exists public.memory_graph_nodes (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  entity_type text not null check (char_length(trim(entity_type)) between 1 and 64),
  name text not null check (char_length(trim(name)) between 1 and 200),
  description text not null default '',
  attributes_json jsonb not null default '{}'::jsonb,
  alternative_names text[] not null default '{}',
  media_reference_id uuid,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'verified', 'rejected', 'conflicting', 'archived')),
  confidence_score numeric(4, 3) not null default 1.000
    check (confidence_score >= 0 and confidence_score <= 1),
  created_by uuid references auth.users(id) on delete set null,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_mg_nodes_id_patient unique (id, patient_id)
);

create index if not exists idx_mg_nodes_patient_type_status
  on public.memory_graph_nodes (patient_id, entity_type, verification_status);

create index if not exists idx_mg_nodes_patient_media_ref
  on public.memory_graph_nodes (patient_id, media_reference_id)
  where media_reference_id is not null;

create index if not exists idx_mg_nodes_fts
  on public.memory_graph_nodes
  using gin (to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(description, '')));

-- 2.2 memory_graph_edges (enforces same-patient integrity via composite FKs)
create table if not exists public.memory_graph_edges (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  source_node_id uuid not null,
  target_node_id uuid not null,
  relationship_type text not null check (char_length(trim(relationship_type)) between 1 and 80),
  confidence_score numeric(4, 3) not null default 1.000
    check (confidence_score >= 0 and confidence_score <= 1),
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'verified', 'rejected', 'conflicting', 'archived')),
  metadata_json jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_mg_edges_id_patient unique (id, patient_id),
  constraint chk_mg_edges_no_self_loop check (source_node_id <> target_node_id),
  constraint fk_mg_edges_source_patient
    foreign key (source_node_id, patient_id)
    references public.memory_graph_nodes(id, patient_id)
    on delete cascade,
  constraint fk_mg_edges_target_patient
    foreign key (target_node_id, patient_id)
    references public.memory_graph_nodes(id, patient_id)
    on delete cascade,
  constraint uq_mg_edges_unique_rel
    unique (patient_id, source_node_id, target_node_id, relationship_type)
);

create index if not exists idx_mg_edges_patient_source
  on public.memory_graph_edges (patient_id, source_node_id, verification_status);

create index if not exists idx_mg_edges_patient_target
  on public.memory_graph_edges (patient_id, target_node_id, verification_status);

-- 2.3 memory_graph_sources (provenance & supporting evidence)
create table if not exists public.memory_graph_sources (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  node_id uuid,
  edge_id uuid,
  source_memory_id uuid,
  evidence_text text not null default '',
  source_type text not null default 'memory'
    check (source_type in ('memory', 'family_member', 'patient_profile', 'caregiver_input', 'ai_extraction', 'video_job')),
  source_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint fk_mg_sources_node_patient
    foreign key (node_id, patient_id)
    references public.memory_graph_nodes(id, patient_id)
    on delete cascade,
  constraint fk_mg_sources_edge_patient
    foreign key (edge_id, patient_id)
    references public.memory_graph_edges(id, patient_id)
    on delete cascade,
  constraint fk_mg_sources_memory_patient
    foreign key (source_memory_id, patient_id)
    references public.memories(id, patient_id)
    on delete cascade
);

create index if not exists idx_mg_sources_patient_node
  on public.memory_graph_sources (patient_id, node_id);

create index if not exists idx_mg_sources_patient_edge
  on public.memory_graph_sources (patient_id, edge_id);

create index if not exists idx_mg_sources_patient_memory
  on public.memory_graph_sources (patient_id, source_memory_id);

-- 2.4 memory_graph_suggestions (AI verification queue)
create table if not exists public.memory_graph_suggestions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  source_memory_id uuid,
  suggestion_type text not null
    check (suggestion_type in ('entity', 'relationship', 'duplicate', 'conflict', 'missing_info', 'category', 'date')),
  suggested_payload jsonb not null default '{}'::jsonb,
  evidence_json jsonb not null default '{}'::jsonb,
  confidence_score numeric(4, 3) not null default 0.500
    check (confidence_score >= 0 and confidence_score <= 1),
  status text not null default 'pending'
    check (status in ('pending', 'verified', 'rejected', 'conflicting', 'archived')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_mg_suggestions_memory_patient
    foreign key (source_memory_id, patient_id)
    references public.memories(id, patient_id)
    on delete cascade
);

create index if not exists idx_mg_suggestions_patient_status
  on public.memory_graph_suggestions (patient_id, status, created_at desc);

-- 2.5 memory_graph_embeddings (pgvector semantic index)
create table if not exists public.memory_graph_embeddings (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  node_id uuid,
  memory_id uuid,
  embedding vector(768) not null,
  embedding_model text not null default 'text-embedding-004',
  content_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_mg_embeddings_node_patient
    foreign key (node_id, patient_id)
    references public.memory_graph_nodes(id, patient_id)
    on delete cascade,
  constraint fk_mg_embeddings_memory_patient
    foreign key (memory_id, patient_id)
    references public.memories(id, patient_id)
    on delete cascade
);

create index if not exists idx_mg_embeddings_patient
  on public.memory_graph_embeddings (patient_id);

create index if not exists idx_mg_embeddings_hnsw
  on public.memory_graph_embeddings
  using hnsw (embedding vector_cosine_ops);

-- 2.6 memory_graph_audit_logs (traceable changes & reversible merges)
create table if not exists public.memory_graph_audit_logs (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(trim(action)) between 1 and 80),
  entity_id uuid,
  entity_type text not null default 'node'
    check (entity_type in ('node', 'edge', 'suggestion', 'merge', 'backfill', 'export', 'sync')),
  previous_data jsonb,
  updated_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_mg_audit_patient_created
  on public.memory_graph_audit_logs (patient_id, created_at desc);

-- 2.7 memory_graph_processing_jobs (async extraction & sync jobs)
create table if not exists public.memory_graph_processing_jobs (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  source_memory_id uuid,
  job_type text not null
    check (job_type in ('extract_entities', 'link_memories', 'backfill_patient', 're_evaluate_memory', 'generate_embeddings')),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'failed')),
  progress integer not null default 0 check (progress between 0 and 100),
  retry_count integer not null default 0 check (retry_count >= 0),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_mg_jobs_memory_patient
    foreign key (source_memory_id, patient_id)
    references public.memories(id, patient_id)
    on delete cascade
);

create index if not exists idx_mg_jobs_patient_status
  on public.memory_graph_processing_jobs (patient_id, status, created_at desc);

-- ============================================================================
-- 3. TRIGGERS (updated_at)
-- ============================================================================

drop trigger if exists set_mg_nodes_updated_at on public.memory_graph_nodes;
create trigger set_mg_nodes_updated_at
  before update on public.memory_graph_nodes
  for each row execute function public.set_updated_at();

drop trigger if exists set_mg_edges_updated_at on public.memory_graph_edges;
create trigger set_mg_edges_updated_at
  before update on public.memory_graph_edges
  for each row execute function public.set_updated_at();

drop trigger if exists set_mg_suggestions_updated_at on public.memory_graph_suggestions;
create trigger set_mg_suggestions_updated_at
  before update on public.memory_graph_suggestions
  for each row execute function public.set_updated_at();

drop trigger if exists set_mg_embeddings_updated_at on public.memory_graph_embeddings;
create trigger set_mg_embeddings_updated_at
  before update on public.memory_graph_embeddings
  for each row execute function public.set_updated_at();

drop trigger if exists set_mg_jobs_updated_at on public.memory_graph_processing_jobs;
create trigger set_mg_jobs_updated_at
  before update on public.memory_graph_processing_jobs
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 4. VECTOR SEARCH RPC
-- ============================================================================

create or replace function public.match_memory_graph_embeddings(
  p_patient_id uuid,
  p_query_embedding vector(768),
  p_match_count integer default 12
)
returns table (
  id uuid,
  node_id uuid,
  memory_id uuid,
  similarity double precision
)
language sql
stable
security definer
set search_path = public
as $$
  select
    e.id,
    e.node_id,
    e.memory_id,
    1 - (e.embedding <=> p_query_embedding) as similarity
  from public.memory_graph_embeddings e
  where e.patient_id = p_patient_id
  order by e.embedding <=> p_query_embedding
  limit greatest(1, least(p_match_count, 50));
$$;

revoke all on function public.match_memory_graph_embeddings(uuid, vector, integer) from public, anon, authenticated;
grant execute on function public.match_memory_graph_embeddings(uuid, vector, integer) to service_role;

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.memory_graph_nodes enable row level security;
alter table public.memory_graph_edges enable row level security;
alter table public.memory_graph_sources enable row level security;
alter table public.memory_graph_suggestions enable row level security;
alter table public.memory_graph_embeddings enable row level security;
alter table public.memory_graph_audit_logs enable row level security;
alter table public.memory_graph_processing_jobs enable row level security;

-- Nodes
drop policy if exists mg_nodes_select on public.memory_graph_nodes;
create policy mg_nodes_select on public.memory_graph_nodes
  for select to authenticated using (public.has_patient_access(patient_id));
drop policy if exists mg_nodes_insert on public.memory_graph_nodes;
create policy mg_nodes_insert on public.memory_graph_nodes
  for insert to authenticated with check (public.has_patient_access(patient_id));
drop policy if exists mg_nodes_update on public.memory_graph_nodes;
create policy mg_nodes_update on public.memory_graph_nodes
  for update to authenticated using (public.has_patient_access(patient_id))
  with check (public.has_patient_access(patient_id));
drop policy if exists mg_nodes_delete on public.memory_graph_nodes;
create policy mg_nodes_delete on public.memory_graph_nodes
  for delete to authenticated using (public.is_patient_owner(patient_id));

-- Edges
drop policy if exists mg_edges_select on public.memory_graph_edges;
create policy mg_edges_select on public.memory_graph_edges
  for select to authenticated using (public.has_patient_access(patient_id));
drop policy if exists mg_edges_insert on public.memory_graph_edges;
create policy mg_edges_insert on public.memory_graph_edges
  for insert to authenticated with check (public.has_patient_access(patient_id));
drop policy if exists mg_edges_update on public.memory_graph_edges;
create policy mg_edges_update on public.memory_graph_edges
  for update to authenticated using (public.has_patient_access(patient_id))
  with check (public.has_patient_access(patient_id));
drop policy if exists mg_edges_delete on public.memory_graph_edges;
create policy mg_edges_delete on public.memory_graph_edges
  for delete to authenticated using (public.is_patient_owner(patient_id));

-- Sources
drop policy if exists mg_sources_select on public.memory_graph_sources;
create policy mg_sources_select on public.memory_graph_sources
  for select to authenticated using (public.has_patient_access(patient_id));
drop policy if exists mg_sources_insert on public.memory_graph_sources;
create policy mg_sources_insert on public.memory_graph_sources
  for insert to authenticated with check (public.has_patient_access(patient_id));
drop policy if exists mg_sources_delete on public.memory_graph_sources;
create policy mg_sources_delete on public.memory_graph_sources
  for delete to authenticated using (public.is_patient_owner(patient_id));

-- Suggestions
drop policy if exists mg_suggestions_select on public.memory_graph_suggestions;
create policy mg_suggestions_select on public.memory_graph_suggestions
  for select to authenticated using (public.has_patient_access(patient_id));
drop policy if exists mg_suggestions_insert on public.memory_graph_suggestions;
create policy mg_suggestions_insert on public.memory_graph_suggestions
  for insert to authenticated with check (public.has_patient_access(patient_id));
drop policy if exists mg_suggestions_update on public.memory_graph_suggestions;
create policy mg_suggestions_update on public.memory_graph_suggestions
  for update to authenticated using (public.has_patient_access(patient_id))
  with check (public.has_patient_access(patient_id));

-- Embeddings
drop policy if exists mg_embeddings_select on public.memory_graph_embeddings;
create policy mg_embeddings_select on public.memory_graph_embeddings
  for select to authenticated using (public.has_patient_access(patient_id));

-- Audit Logs (read-only for authorized caregivers)
drop policy if exists mg_audit_select on public.memory_graph_audit_logs;
create policy mg_audit_select on public.memory_graph_audit_logs
  for select to authenticated using (public.has_patient_access(patient_id));

-- Processing Jobs
drop policy if exists mg_jobs_select on public.memory_graph_processing_jobs;
create policy mg_jobs_select on public.memory_graph_processing_jobs
  for select to authenticated using (public.has_patient_access(patient_id));

commit;
