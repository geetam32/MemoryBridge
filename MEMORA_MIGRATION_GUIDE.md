# MEMORA AI — Database Migration & Rollback Guide

## Overview
No new destructive migrations were required for Caregiver Panel 2.0 because the backend and schema extensions were built cleanly on top of existing tables (`001` through `007`).

## Required Migrations (In Order)
1. `supabase/migrations/001_auth_and_patients.sql` — Caregiver profiles, patients, `caregiver_patient_access`, RLS helpers.
2. `supabase/migrations/002_memories_media_and_approvals.sql` — `memories`, `memory_media`, `memory_ai_suggestions`, `approval_audit_logs`, `memory_collections`, `collection_items`, and private buckets `memory-originals` & `memory-thumbnails`.
3. `supabase/migrations/003_memory_approval_rpcs.sql` — `rpc_set_memory_approval` and `rpc_review_suggestions`.
4. `supabase/migrations/004_sessions_videos_insights_notifications.sql` — `reminiscence_sessions`, `session_activities`, `conversation_turns`, `caregiver_observations`, `video_jobs`, `recommendations`, `notifications`, and private buckets `voice-recordings` & `generated-video`.
5. `supabase/migrations/005_ffmpeg_memory_films.sql` — `ffmpeg_slideshow` provider support, `permitted_music_tracks`, `claim_video_job` RPC.
6. `supabase/migrations/006_telugu_voice_companion.sql` — `patients.speech_cloud_consent`, `memories.location_text`, `memory_companion_answers`, `companion_audio_cache`.
7. `supabase/migrations/007_memora_patient_panel.sql` — `family_members` and `caregiver_assistance_requests` with `has_patient_access(patient_id)` RLS policies.

## Application Instructions
- Open the Supabase Dashboard -> SQL Editor (or run `supabase db push` with the Supabase CLI).
- Apply `007_memora_patient_panel.sql` if not already applied. All statements use `CREATE TABLE IF NOT EXISTS`, `DROP POLICY IF EXISTS`, and `DROP TRIGGER IF EXISTS` so they are idempotent and preserve existing records.

## Rollback Considerations
If `007_memora_patient_panel.sql` must be rolled back in a non-production environment:
```sql
drop table if exists public.caregiver_assistance_requests;
drop table if exists public.family_members;
```
Do **not** run destructive `DROP TABLE` statements on production databases containing live family or assistance records.
