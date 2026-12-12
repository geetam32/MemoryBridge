# Migration reconciliation matrix

**Clean reconstruction completed on the isolated project.** The four alternate scenarios remain unexecuted. Hosted test results do not identify the state of the existing Memora database. [Actual hosted verification](TASK_02B1_HOSTED_VERIFICATION_REPORT.md)

Task 2B1 regenerated the identical clean digest. Diagnostic changes leave fixture SQL and the historical source checksums intact. [Hosted verification update](TASK_02B1_HOSTED_VERIFICATION_REPORT.md)

**Source** Checkpoint `68cb383`. Catalog and ledger verification against a database are pending. Scratch IDs and normalized-LF SHA-256 values are in the [fixture manifest](../../supabase/test_fixtures/manifest.json).

| Literal version | Scratch ID | Source | Dependencies and reconciliation checks |
| --- | --- | --- | --- |
| `0001` | 001 | `0001_placeholder.sql` | Comment only |
| `001` | 002 | `001_auth_and_patients.sql` | Managed Auth users/roles, profile and owner triggers, caregiver access helpers |
| `002` | 003 | `002_memories_media_and_approvals.sql` | 001, Storage buckets/objects, cross-patient composite keys, owner guards and immutable audit |
| `003` | 004 | `003_memory_approval_rpcs.sql` | 002, service-only memory and suggestion RPCs |
| `004` | 005 | `004_sessions_videos_insights_notifications.sql` | 001/002, sessions and media tables, voice and generated-video buckets |
| `005` | 006 | `005_everyday_care.sql` | 001/002, Everyday service-only grant. Plain table and index creation are non-idempotent. |
| `005` | 007 | `005_ffmpeg_memory_films.sql` | 004, replaced video checks, FFmpeg version/source/claim fields, permitted tracks, service-only claim RPC |
| `006` | 008 | `006_telugu_voice_companion.sql` | 001/002/004, speech consent fields, approved location and group caption, answer/cache table constraints and private voice storage |
| `007` | 009 | `007_memora_patient_panel.sql` | 001/004, family visibility and caregiver assistance. Review overly broad direct write policies. |
| `008` | 010 | `008_memory_knowledge_graph.sql` | 001/002, pgvector (768), patient-scoped graph FKs, job/audit tables, service-only vector RPC |

The v3.6.0 filename matcher accepts digit strings and sorts filenames by UTF-8 bytes. Migration-list pairing compares version text. It preserves leading zeros, so `0001` and `001` are different identifiers. Both `005_*.sql` files are discoverable filenames with the same literal version, so the ledger version alone cannot establish which contents ran. This finding was source-verified without running migration list against a database. [v3.6.0 filename discovery](https://github.com/supabase/cli/blob/v3.6.0/apps/cli/src/command-internal/migration-list.ts) · [v3.6.0 migration list pairing](https://github.com/supabase/cli/blob/v3.6.0/apps/cli/src/commands/migration/list/list.format.ts)

Migration wrappers are removed only in generated scratch bundles so one transaction owns fixture execution. Original SQL files stay byte-for-byte intact. The 020 draft adds explicit API grants, narrows direct writes, tightens voice/video Storage access and resolves the vector operator schema. The 021 draft is the Everyday Care prototype. Managed Auth and Storage are prerequisites; both are used through app policies and fixture identities. Trigger/function replacement, CHECK replacement, RLS/ACL changes and seed inserts are not proof of convergence. A catalog mismatch requires deliberate reconciliation.

## Scenario matrix

| Plan | Historical start after base 001–004 | Correction | Preservation check | Result |
| --- | --- | --- | --- | --- |
| `clean` | Empty app schema | Both 005 bodies, then 006–008 and drafts | Clean-target preflight, catalog suite | Syntax checked; hosted blocked |
| `everyday-only` | Everyday 005 | Apply FFmpeg 005, then 006–008 and drafts | Synthetic patient, memory, Everyday entry IDs/values | Syntax checked; hosted blocked |
| `ffmpeg-only` | FFmpeg 005 | Apply Everyday 005, then 006–008 and drafts | Synthetic patient, memory, music track IDs/values | Syntax checked; hosted blocked |
| `both-005` | Both bodies | Skip both already constructed bodies, apply 006–008 and drafts | Verify both fixture witnesses | Syntax checked; hosted blocked |
| `partial-006` | Both 005 bodies and only the two correct consent columns | Assert exact partial-column type/default/nullability and absence of remaining objects, then apply 006–008 and drafts | Verify both 005 witnesses and unchanged synthetic IDs | Syntax checked; hosted blocked |

Each alternate scenario constructs its declared starting shape in a separately authorized empty project. A generated footprint check precedes correction. Synthetic witness users/rows are removed within the transaction. These bundles are controlled scenarios and do not establish equivalence with any historical hosted Memora catalog.

## Existing database handoff

An independently authorized maintainer should establish the literal ledger metadata and inventory both 005 footprints, including FFmpeg constraints and the Everyday table and grants. Confirm 006 column types/defaults, answers/cache indexes and policies, and real Data API metadata. Use read-only transactions and approved TLS credentials. Compare schema-only definitions for app tables, constraints, routines, grants, trigger targets, and the app's Auth/Storage policy footprint against an isolated run. Restrict bucket inspection to expected configuration metadata and avoid object listings and application records. Derive an unused forward-only version and a reviewed state-specific transition after comparing these results. Rehearse backup restore and rollback on an isolated environment, preserve IDs and audit history, and require separate approval before production rollout. [Maintainer reconciliation plan](DATABASE_RECONCILIATION_PLAN.md)

## Checked-in definition inventory

The following inventory is derived from the historical SQL. The sources remain authoritative for constraint expressions, policy predicates, index expressions and grant details.
### `0001_placeholder.sql`

Comment-only placeholder.

### `001_auth_and_patients.sql`

- `public.caregiver_profiles` columns `id`, `display_name`, `created_at`, `updated_at`.
- `public.patients` columns `id`, `display_name`, `preferred_language`, `accessibility_preferences`, `created_by`, `created_at`, `updated_at`.
- `public.caregiver_patient_access` columns `id`, `caregiver_id`, `patient_id`, `role`, `status`, `created_at`, `updated_at`.
- Functions — `public.set_updated_at`, `public.has_patient_access`, `public.is_patient_owner`, `public.handle_new_user`, `public.handle_new_patient`.
- Indexes — `idx_caregiver_patient_access_caregiver_id`, `idx_caregiver_patient_access_patient_id`.
- Triggers — `set_caregiver_profiles_updated_at`, `set_patients_updated_at`, `set_caregiver_patient_access_updated_at`, `on_auth_user_created`, `on_patient_created`.
- Policies — `caregiver_profiles_select_own`, `caregiver_profiles_update_own`, `patients_select_authorised`, `patients_insert_own`, `patients_update_authorised`, `patients_delete_owner`, `access_select_own_or_owner`, `access_insert_owner`, `access_update_owner`, `access_delete_owner`.

### `002_memories_media_and_approvals.sql`

- `public.memories` columns `id`, `patient_id`, `title`, `caption`, `story_text`, `category`, `event_date`, `people_notes`, `language`, `approval_status`, `approved_by`, `approved_at`, `created_by`, `created_at`, `updated_at`.
- `public.memory_media` columns `id`, `memory_id`, `patient_id`, `media_type`, `storage_bucket`, `storage_path`, `thumbnail_status`, `thumbnail_bucket`, `thumbnail_path`, `original_filename`, `mime_type`, `file_size_bytes`, `upload_status`, `verifying_started_at`, `alt_text`, `sort_order`, `metadata`, `created_by`, `created_at`, `updated_at`.
- `public.memory_ai_suggestions` columns `id`, `memory_id`, `patient_id`, `media_id`, `provider`, `model`, `suggestion_type`, `suggestion_json`, `status`, `reviewed_by`, `reviewed_at`, `review_note`, `version`, `created_at`, `updated_at`.
- `public.approval_audit_logs` columns `id`, `patient_id`, `memory_id`, `suggestion_id`, `target_type`, `target_id`, `actor_type`, `actor_id`, `actor_label`, `action`, `previous_status`, `new_status`, `batch_id`, `changes_json`, `created_at`.
- `public.memory_collections` columns `id`, `patient_id`, `title`, `description`, `created_by`, `created_at`, `updated_at`.
- `public.collection_items` columns `id`, `collection_id`, `memory_id`, `patient_id`, `sort_order`, `created_at`.
- Named constraints — `uq_memories_id_patient`, `fk_memory_media_memory_patient`, `uq_memory_media_id_memory_patient`, `chk_memory_media_thumb_by_type`, `chk_memory_media_thumb_path_coupling`, `fk_suggestions_memory_patient`, `fk_suggestions_media_memory_patient`, `uq_suggestions_id_memory_patient`, `chk_audit_target_memory_no_suggestion`, `chk_audit_actor_system_no_id`, `uq_memory_collections_id_patient`, `uq_collection_items_collection_memory`, `fk_collection_items_collection_patient`, `fk_collection_items_memory_patient`.
- Indexes — `idx_memories_patient_approval`, `idx_memories_patient_category`, `idx_memory_media_thumbnail_path_unique`, `idx_memory_media_memory_order`, `idx_memory_media_pending_cleanup`, `idx_memory_ai_suggestions_memory_id`, `idx_memory_ai_suggestions_patient_status`, `idx_audit_patient_created`, `idx_audit_target`, `idx_audit_batch`, `idx_memory_collections_patient_id`, `idx_collection_items_collection_order`.
- Triggers — `set_memories_updated_at`, `set_memory_media_updated_at`, `set_memory_ai_suggestions_updated_at`, `set_memory_collections_updated_at`, `trg_memories_owner_approval`, `trg_approval_audit_validate_insert`, `trg_approval_audit_immutable`.
- Functions — `public.enforce_memory_approval_owner_only`, `public.validate_approval_audit_insert`, `public.prevent_audit_log_mutation`, `public.try_parse_uuid`, `public.storage_object_patient_id`.
- Policies — `memories_select_authorised`, `memories_insert_authorised`, `memories_update_authorised`, `memory_media_select_authorised`, `memory_media_update_authorised`, `suggestions_select_authorised`, `suggestions_update_authorised`, `suggestions_delete_owner`, `audit_logs_select_authorised`, `collections_select_authorised`, `collections_insert_authorised`, `collections_update_authorised`, `collections_delete_owner`, `collection_items_select_authorised`, `collection_items_insert_authorised`, `collection_items_update_authorised`, `collection_items_delete_authorised`, `memory_storage_select_authorised`.

### `003_memory_approval_rpcs.sql`

- Functions — `public.rpc_set_memory_approval`, `public.rpc_review_suggestions`.

### `004_sessions_videos_insights_notifications.sql`

- `public.reminiscence_sessions` columns `id`, `patient_id`, `collection_id`, `title`, `language`, `status`, `access_token_hash`, `started_at`, `ended_at`, `created_by`, `created_at`, `updated_at`.
- `public.session_activities` columns `id`, `session_id`, `patient_id`, `memory_id`, `activity_type`, `duration_seconds`, `metadata`, `created_at`.
- `public.conversation_turns` columns `id`, `session_id`, `patient_id`, `role`, `language`, `transcript_text`, `response_text`, `referenced_memory_ids`, `is_uncertain`, `audio_storage_path`, `provider`, `model`, `created_at`.
- `public.caregiver_observations` columns `id`, `patient_id`, `session_id`, `author_id`, `note`, `created_at`, `updated_at`.
- `public.video_jobs` columns `id`, `patient_id`, `collection_id`, `title`, `provider`, `idempotency_key`, `status`, `approval_status`, `progress`, `storyboard_json`, `clips_json`, `settings_json`, `output_bucket`, `output_path`, `error_code`, `error_message`, `attempts`, `approved_by`, `approved_at`, `created_by`, `created_at`, `updated_at`.
- `public.recommendations` columns `id`, `patient_id`, `title`, `recommendation_text`, `basis_json`, `status`, `edited_text`, `acted_by`, `acted_at`, `created_by`, `created_at`, `updated_at`.
- `public.notifications` columns `id`, `caregiver_id`, `patient_id`, `kind`, `title`, `message`, `link_path`, `is_read`, `created_at`.
- Indexes — `idx_reminiscence_sessions_patient_started`, `idx_session_activities_session`, `idx_session_activities_patient`, `idx_conversation_turns_session`, `idx_caregiver_observations_patient`, `idx_video_jobs_patient_status`, `idx_recommendations_patient`, `idx_notifications_caregiver_unread`.
- Triggers — `set_reminiscence_sessions_updated_at`, `set_caregiver_observations_updated_at`, `set_video_jobs_updated_at`, `set_recommendations_updated_at`.
- Policies — `sessions_select_access`, `sessions_insert_access`, `sessions_update_access`, `activities_select_access`, `activities_insert_access`, `turns_select_access`, `turns_insert_access`, `observations_select_access`, `observations_insert_access`, `observations_delete_owner`, `video_jobs_select_access`, `video_jobs_insert_access`, `video_jobs_update_owner`, `recommendations_select_access`, `recommendations_insert_access`, `recommendations_update_access`, `notifications_select_own`, `notifications_update_own`, `voice_recordings_select_access`, `generated_video_select_access`.

### `005_everyday_care.sql`

- `public.everyday_entries` columns `id`, `patient_id`, `kind`, `title`, `detail`, `aliases`, `memory_id`, `author_id`, `author_name`, `accepted_by`, `accepted_name`, `created_at`.
- Indexes — `everyday_patient_kind_time`.

### `005_ffmpeg_memory_films.sql`

- `public.permitted_music_tracks` columns `id`, `title`, `mood`, `storage_bucket`, `storage_path`, `duration_seconds`, `is_active`, `created_at`.
- Named constraints — `video_jobs_provider_check`, `video_jobs_status_check`.
- Added columns — `public.video_jobs.film_version_id`, `public.video_jobs.version_number`, `public.video_jobs.parent_job_id`, `public.video_jobs.input_hash`, `public.video_jobs.input_snapshot_json`, `public.video_jobs.source_memory_ids`, `public.video_jobs.source_media_ids`, `public.video_jobs.claim_token`, `public.video_jobs.claimed_at`, `public.video_jobs.claimed_by`, `public.video_jobs.output_duration_seconds`, `public.video_jobs.output_metadata_json`.
- Indexes — `idx_video_jobs_patient_version`, `idx_video_jobs_status_claimed`.
- Policies — `permitted_music_tracks_select_auth`.
- Functions — `public.claim_video_job`.

### `006_telugu_voice_companion.sql`

- `public.memory_companion_answers` columns `id`, `memory_id`, `patient_id`, `question_id`, `question_text`, `question_aliases`, `answer_text`, `language`, `approved_recording_media_id`, `approval_status`, `answer_revision`, `approved_by`, `approved_at`, `created_by`, `created_at`, `updated_at`.
- `public.companion_audio_cache` columns `id`, `patient_id`, `memory_id`, `question_id`, `answer_revision`, `locale`, `voice_name`, `content_hash`, `storage_bucket`, `storage_path`, `mime_type`, `created_at`.
- Added columns — `public.patients.speech_cloud_consent`, `public.patients.speech_consent_updated_at`, `public.memories.location_text`, `public.memories.group_caption`.
- Indexes — `idx_memory_companion_answers_mem`, `idx_companion_audio_cache_lookup`.
- Policies — `memory_companion_answers_select_access`, `memory_companion_answers_insert_access`, `memory_companion_answers_update_owner`, `companion_audio_cache_select_access`.
- Triggers — `set_memory_companion_answers_updated_at`.

### `007_memora_patient_panel.sql`

- `public.family_members` columns `id`, `patient_id`, `preferred_name`, `relationship`, `introduction`, `photo_bucket`, `photo_path`, `voice_bucket`, `voice_path`, `contact_phone`, `contact_label`, `is_visible`, `sort_order`, `created_by`, `created_at`, `updated_at`.
- `public.caregiver_assistance_requests` columns `id`, `patient_id`, `session_id`, `status`, `note`, `created_at`.
- Indexes — `idx_family_members_patient_visible`, `idx_caregiver_assistance_patient`.
- Triggers — `set_family_members_updated_at`.
- Policies — `family_members_select_access`, `family_members_insert_access`, `family_members_update_access`, `family_members_delete_access`, `caregiver_assistance_select_access`, `caregiver_assistance_insert_access`, `caregiver_assistance_update_access`.

### `008_memory_knowledge_graph.sql`

- `public.memory_graph_nodes` columns `id`, `patient_id`, `entity_type`, `name`, `description`, `attributes_json`, `alternative_names`, `media_reference_id`, `verification_status`, `confidence_score`, `created_by`, `verified_by`, `verified_at`, `created_at`, `updated_at`.
- `public.memory_graph_edges` columns `id`, `patient_id`, `source_node_id`, `target_node_id`, `relationship_type`, `confidence_score`, `verification_status`, `metadata_json`, `created_by`, `verified_by`, `verified_at`, `created_at`, `updated_at`.
- `public.memory_graph_sources` columns `id`, `patient_id`, `node_id`, `edge_id`, `source_memory_id`, `evidence_text`, `source_type`, `source_metadata`, `created_at`.
- `public.memory_graph_suggestions` columns `id`, `patient_id`, `source_memory_id`, `suggestion_type`, `suggested_payload`, `evidence_json`, `confidence_score`, `status`, `reviewed_by`, `reviewed_at`, `created_at`, `updated_at`.
- `public.memory_graph_embeddings` columns `id`, `patient_id`, `node_id`, `memory_id`, `embedding`, `embedding_model`, `content_hash`, `created_at`, `updated_at`.
- `public.memory_graph_audit_logs` columns `id`, `patient_id`, `actor_id`, `action`, `entity_id`, `entity_type`, `previous_data`, `updated_data`, `created_at`.
- `public.memory_graph_processing_jobs` columns `id`, `patient_id`, `source_memory_id`, `job_type`, `status`, `progress`, `retry_count`, `error_message`, `created_at`, `updated_at`.
- Extensions — `vector`.
- Named constraints — `uq_mg_nodes_id_patient`, `uq_mg_edges_id_patient`, `chk_mg_edges_no_self_loop`, `fk_mg_edges_source_patient`, `fk_mg_edges_target_patient`, `uq_mg_edges_unique_rel`, `fk_mg_sources_node_patient`, `fk_mg_sources_edge_patient`, `fk_mg_sources_memory_patient`, `fk_mg_suggestions_memory_patient`, `fk_mg_embeddings_node_patient`, `fk_mg_embeddings_memory_patient`, `fk_mg_jobs_memory_patient`.
- Indexes — `idx_mg_nodes_patient_type_status`, `idx_mg_nodes_patient_media_ref`, `idx_mg_nodes_fts`, `idx_mg_edges_patient_source`, `idx_mg_edges_patient_target`, `idx_mg_sources_patient_node`, `idx_mg_sources_patient_edge`, `idx_mg_sources_patient_memory`, `idx_mg_suggestions_patient_status`, `idx_mg_embeddings_patient`, `idx_mg_embeddings_hnsw`, `idx_mg_audit_patient_created`, `idx_mg_jobs_patient_status`.
- Triggers — `set_mg_nodes_updated_at`, `set_mg_edges_updated_at`, `set_mg_suggestions_updated_at`, `set_mg_embeddings_updated_at`, `set_mg_jobs_updated_at`.
- Functions — `public.match_memory_graph_embeddings`.
- Policies — `mg_nodes_select`, `mg_nodes_insert`, `mg_nodes_update`, `mg_nodes_delete`, `mg_edges_select`, `mg_edges_insert`, `mg_edges_update`, `mg_edges_delete`, `mg_sources_select`, `mg_sources_insert`, `mg_sources_delete`, `mg_suggestions_select`, `mg_suggestions_insert`, `mg_suggestions_update`, `mg_embeddings_select`, `mg_audit_select`, `mg_jobs_select`.
