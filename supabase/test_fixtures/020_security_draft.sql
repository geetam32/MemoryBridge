-- Isolated draft. Existing backend APIs write these tables through service_role.
revoke insert, update, delete on public.reminiscence_sessions from public, anon, authenticated;
revoke select on public.reminiscence_sessions from public, anon, authenticated;
grant select (id, patient_id, collection_id, title, language, status, started_at, ended_at,
              created_by, created_at, updated_at) on public.reminiscence_sessions to authenticated;
revoke update on public.patients from public, anon, authenticated;
grant update (display_name, preferred_language, accessibility_preferences) on public.patients to authenticated;
-- Direct patient INSERT also cannot self-assign consent.
revoke insert on public.patients from public, anon, authenticated;
grant insert (display_name, preferred_language, accessibility_preferences, created_by) on public.patients to authenticated;

revoke insert, update, delete on public.memory_companion_answers, public.family_members,
    public.memory_graph_nodes, public.memory_graph_edges, public.memory_graph_sources
    from public, anon, authenticated;
revoke all on public.companion_audio_cache from public, anon, authenticated;
-- Keep generated and genuine recordings mediated by FastAPI. No ordinary storage read bypass.
drop policy voice_recordings_select_access on storage.objects;
drop policy generated_video_select_access on storage.objects;


-- Explicit Data API grants for the isolated suite, independent of project default grants.
grant select on public.patients, public.memories, public.caregiver_patient_access,
  public.family_members, public.memory_companion_answers,
  public.memory_graph_nodes, public.memory_graph_edges, public.memory_graph_sources to authenticated;
grant select, insert, update, delete on public.patients, public.caregiver_patient_access,
  public.memories, public.memory_media, public.memory_companion_answers, public.companion_audio_cache,
  public.family_members, public.caregiver_assistance_requests, public.everyday_entries,
  public.reminiscence_sessions, public.session_activities, public.conversation_turns,
  public.collection_items, public.memory_collections, public.video_jobs,
  public.memory_graph_nodes, public.memory_graph_edges, public.memory_graph_sources to service_role;

-- Resolve pgvector operators whether the managed extension lives in public or extensions.
alter function public.match_memory_graph_embeddings(uuid, vector, integer)
  set search_path = public, extensions;
