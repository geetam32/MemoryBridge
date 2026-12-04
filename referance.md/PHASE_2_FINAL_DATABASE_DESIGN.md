# MemoryBridge — Phase 2: Final Database & Storage Architecture Design

**Document Date:** 26 November 2026  
**Author:** Senior Software Architect  
**Project:** MemoryBridge (Temporary Working Name)  
**Status:** Proposed Final Design (Pending Team Review — **No code or SQL changes made**)

---

## 1. Executive Summary

This document defines the final proposed PostgreSQL database schema, Row Level Security (RLS) policies, caregiver approval workflow, and Supabase Storage architecture for **Phase 2** of MemoryBridge.

It builds directly upon the verified **Phase 1** foundation in [001_auth_and_patients.sql](file:///f:/Projects/MemoryBridge-main/supabase/migrations/001_auth_and_patients.sql) and addresses the gaps identified in [PHASE_2_DATABASE_STORAGE_AUDIT.md](file:///f:/Projects/MemoryBridge-main/PHASE_2_DATABASE_STORAGE_AUDIT.md).

### Key Design Decisions Incorporated
1. **Multi-Asset Memories (`memories` + `memory_media`):** A single memory (e.g., *"Family Wedding"*) is modeled as a logical container in `memories` that can hold one or more media assets (photos, videos, audio recordings) in `memory_media`.
2. **Granular & Bulk AI Approval (`memory_ai_suggestions` + `approval_audit_logs`):** Each AI suggestion has an independent status (`pending`, `approved`, `rejected`). Caregivers can approve/reject suggestions individually or in explicit bulk batches—never automatically. An append-only `approval_audit_logs` table records every review decision and edit.
3. **Strict Privacy & Service-Role Safety:** All new tables enforce RLS using the existing `public.has_patient_access(patient_id)` and `public.is_patient_owner(patient_id)` functions. Because the FastAPI backend uses `SUPABASE_SERVICE_ROLE_KEY`, every backend repository/service method must also validate patient access via `require_patient_access` before executing queries.
4. **Private Storage Buckets:** Phase 2 provisions `memory-originals` and `memory-thumbnails` as private buckets (`public = false`) accessed exclusively via backend-issued short-lived signed URLs. Voice and video buckets are documented for Phases 4 and 5.

### Verified Existing vs. Proposed Architecture
- **Existing & Verified (Phase 1):** `public.caregiver_profiles`, `public.patients`, `public.caregiver_patient_access`, helper functions `has_patient_access` / `is_patient_owner`, triggers `set_updated_at` / `handle_new_user` / `handle_new_patient`, and FastAPI `PatientRepository` / `PatientService`.
- **Proposed (Phase 2+):** All 11 tables, storage buckets, RLS policies, and workflows specified below.

---

## 2. Review of Existing Phase 1 Architecture

The existing schema in [001_auth_and_patients.sql](file:///f:/Projects/MemoryBridge-main/supabase/migrations/001_auth_and_patients.sql) is preserved **unchanged**:

| Existing Object | Type | Role in Phase 2+ Architecture |
|---|---|---|
| `public.caregiver_profiles` | Table | Referenced for caregiver display names and reviewer attribution. |
| `public.patients` | Table | Root tenant entity. Every memory, collection, session, video job, and recommendation is scoped to `patient_id`. |
| `public.caregiver_patient_access` | Table | Source of truth for `owner` and `family` permissions (`active` / `revoked`). |
| `public.set_updated_at()` | Trigger Function | Reused across all new mutable tables to maintain `updated_at` timestamps. |
| `public.has_patient_access(uuid)` | SQL Function (`SECURITY DEFINER`) | Reused in RLS policies for all patient-scoped tables (`SELECT`, `INSERT`, `UPDATE`). |
| `public.is_patient_owner(uuid)` | SQL Function (`SECURITY DEFINER`) | Reused in RLS policies for destructive or owner-only actions (`DELETE`). |

---

## 3. Complete Mermaid ER Diagram

```mermaid
erDiagram
    %% Existing Phase 1 Tables
    auth_users ||--o| caregiver_profiles : "1:1 profile"
    auth_users ||--o{ caregiver_patient_access : "has access"
    patients ||--o{ caregiver_patient_access : "authorized for"

    %% Phase 2+ Proposed Tables
    patients ||--o{ memories : "owns"
    memories ||--o{ memory_media : "contains 1..N assets"
    memories ||--o{ memory_ai_suggestions : "has AI suggestions"
    memory_ai_suggestions ||--o{ approval_audit_logs : "audited by"

    patients ||--o{ memory_collections : "groups"
    memory_collections ||--o{ collection_items : "contains"
    memories ||--o{ collection_items : "included in"

    patients ||--o{ reminiscence_sessions : "participates in"
    reminiscence_sessions ||--o{ session_activities : "logs"
    memories ||--o{ session_activities : "referenced in"
    reminiscence_sessions ||--o{ caregiver_observations : "annotated by"

    patients ||--o{ video_jobs : "generates"
    memory_collections ||--o{ video_jobs : "source collection"

    patients ||--o{ recommendations : "receives"

    patients {
        uuid id PK
        text display_name
        text preferred_language
        jsonb accessibility_preferences
    }

    memories {
        uuid id PK
        uuid patient_id FK
        text title
        text caption
        text category
        date event_date
        text people_notes
        text approval_status
        uuid created_by FK
    }

    memory_media {
        uuid id PK
        uuid memory_id FK
        uuid patient_id FK
        text media_type
        text storage_bucket
        text storage_path
        text thumbnail_path
        text original_filename
        text mime_type
        bigint file_size_bytes
        text upload_status
        jsonb metadata
    }

    memory_ai_suggestions {
        uuid id PK
        uuid memory_id FK
        uuid patient_id FK
        text provider
        text model
        text suggestion_type
        jsonb suggestion_json
        text status
        uuid reviewed_by FK
        timestamptz reviewed_at
    }

    approval_audit_logs {
        uuid id PK
        uuid suggestion_id FK
        uuid memory_id FK
        uuid patient_id FK
        uuid actor_id FK
        text action
        text previous_status
        text new_status
        uuid batch_id
        jsonb changes_json
    }

    memory_collections {
        uuid id PK
        uuid patient_id FK
        text title
        text description
        uuid created_by FK
    }

    collection_items {
        uuid id PK
        uuid collection_id FK
        uuid memory_id FK
        int sort_order
    }

    reminiscence_sessions {
        uuid id PK
        uuid patient_id FK
        timestamptz started_at
        timestamptz ended_at
        text status
        text language
    }

    session_activities {
        uuid id PK
        uuid session_id FK
        uuid memory_id FK
        text activity_type
        int duration_seconds
    }

    caregiver_observations {
        uuid id PK
        uuid session_id FK
        uuid patient_id FK
        uuid author_id FK
        text note
    }

    video_jobs {
        uuid id PK
        uuid patient_id FK
        uuid collection_id FK
        text provider
        text status
        int progress
        text output_path
        jsonb storyboard_json
    }

    recommendations {
        uuid id PK
        uuid patient_id FK
        jsonb basis_json
        text recommendation_text
        text status
    }
```

---

## 4. Memory & Media Relationship Diagram

One logical memory acts as a parent container for multiple media files, while AI suggestions attach to the memory (and optionally reference a specific `memory_media` asset in `suggestion_json` or `media_id`).

```mermaid
flowchart LR
    M["memories<br/>Title: Family Wedding<br/>Category: Celebration<br/>Status: approved"]
    
    M --> M1["memory_media #1<br/>type: image<br/>bucket: memory-originals<br/>path: .../media-1/original.jpg"]
    M --> M2["memory_media #2<br/>type: image<br/>bucket: memory-originals<br/>path: .../media-2/original.png"]
    M --> M3["memory_media #3<br/>type: video<br/>bucket: memory-originals<br/>path: .../media-3/original.mp4"]
    M --> M4["memory_media #4<br/>type: audio<br/>bucket: memory-originals<br/>path: .../media-4/original.mp3"]

    M --> S1["memory_ai_suggestions #1<br/>type: title_caption<br/>status: approved"]
    M --> S2["memory_ai_suggestions #2<br/>type: category<br/>status: pending"]
    M --> S3["memory_ai_suggestions #3<br/>type: event_date<br/>status: rejected"]
```

---

## 5. Final Table Specifications

> **Design Convention:** Including `patient_id` on child tables (`memory_media`, `memory_ai_suggestions`, `approval_audit_logs`, `caregiver_observations`) is an intentional denormalization for RLS performance—it allows PostgreSQL RLS policies to evaluate `public.has_patient_access(patient_id)` directly without multi-table joins on every row scan.

### 5.1 `public.memories`
*Purpose:* Stores the core personal memory record (title, story/caption, category, event date, caregiver-entered people notes, and patient-facing approval state).

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `patient_id` | `uuid` | No | — | `REFERENCES public.patients(id) ON DELETE CASCADE` |
| `title` | `text` | No | — | `CHECK (char_length(trim(title)) > 0 AND char_length(title) <= 160)` |
| `caption` | `text` | Yes | `NULL` | `CHECK (caption IS NULL OR char_length(caption) <= 2000)` |
| `story_text` | `text` | Yes | `NULL` | For written stories or extended caregiver-approved narrative |
| `category` | `text` | No | `'Family'` | `CHECK (category IN ('Family', 'Celebration', 'Travel', 'Daily life'))` |
| `event_date` | `date` | Yes | `NULL` | Structured date (when known/verified) |
| `people_notes` | `text` | Yes | `NULL` | Caregiver-entered names/relationships only (no face recognition) |
| `language` | `text` | No | `'en'` | `CHECK (language IN ('en', 'te', 'mixed'))` |
| `approval_status` | `text` | No | `'pending_review'` | `CHECK (approval_status IN ('pending_review', 'approved', 'rejected'))` |
| `approved_by` | `uuid` | Yes | `NULL` | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `approved_at` | `timestamptz` | Yes | `NULL` | — |
| `created_by` | `uuid` | No | — | `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `created_at` | `timestamptz` | No | `now()` | — |
| `updated_at` | `timestamptz` | No | `now()` | Trigger `set_updated_at()` |

- **Indexes:**
  - `idx_memories_patient_id` on `(patient_id)`
  - `idx_memories_patient_approval` on `(patient_id, approval_status)` (optimizes patient-facing queries)
  - `idx_memories_patient_category` on `(patient_id, category)`
- **RLS Policies:**
  - `SELECT`, `INSERT`, `UPDATE`: `public.has_patient_access(patient_id)`
  - `DELETE`: `public.is_patient_owner(patient_id)` (or `has_patient_access(patient_id)` if family caregivers may delete; recommended: `is_patient_owner(patient_id)` or creator check).
- **Deletion Behavior:** `ON DELETE CASCADE` removes child `memory_media`, `memory_ai_suggestions`, and `collection_items`. Backend service must also purge associated files from Supabase Storage before or after DB deletion.

---

### 5.2 `public.memory_media`
*Purpose:* Stores individual media assets (photos, videos, audio recordings) belonging to a memory in a 1-to-many relationship.

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `memory_id` | `uuid` | No | — | `REFERENCES public.memories(id) ON DELETE CASCADE` |
| `patient_id` | `uuid` | No | — | `REFERENCES public.patients(id) ON DELETE CASCADE` |
| `media_type` | `text` | No | — | `CHECK (media_type IN ('image', 'video', 'audio'))` |
| `storage_bucket` | `text` | No | `'memory-originals'` | `CHECK (storage_bucket IN ('memory-originals'))` |
| `storage_path` | `text` | No | — | `UNIQUE`, `CHECK (char_length(trim(storage_path)) > 0)` |
| `thumbnail_bucket` | `text` | Yes | `'memory-thumbnails'` | — |
| `thumbnail_path` | `text` | Yes | `NULL` | Path to generated `.webp` thumbnail |
| `original_filename` | `text` | No | — | `CHECK (char_length(trim(original_filename)) > 0)` |
| `mime_type` | `text` | No | — | Validated against allowlist in backend |
| `file_size_bytes` | `bigint` | No | — | `CHECK (file_size_bytes > 0 AND file_size_bytes <= 52428800)` (50 MB max) |
| `upload_status` | `text` | No | `'pending'` | `CHECK (upload_status IN ('pending', 'uploaded', 'failed'))` |
| `alt_text` | `text` | Yes | `NULL` | Accessibility description |
| `sort_order` | `int` | No | `0` | Display order within the memory |
| `metadata` | `jsonb` | No | `'{}'::jsonb` | Dimensions (`width`, `height`), `duration_seconds`, etc. |
| `created_by` | `uuid` | No | — | `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `created_at` | `timestamptz` | No | `now()` | — |
| `updated_at` | `timestamptz` | No | `now()` | Trigger `set_updated_at()` |

- **Indexes:**
  - `idx_memory_media_memory_id` on `(memory_id, sort_order)`
  - `idx_memory_media_patient_id` on `(patient_id)`
- **RLS Policies:**
  - `SELECT`, `INSERT`, `UPDATE`, `DELETE`: `public.has_patient_access(patient_id)`
- **Deletion Behavior:** Cascades when parent `memories` or `patients` row is deleted. Backend must clean up `storage_path` and `thumbnail_path` in Supabase Storage.

---

### 5.3 `public.memory_ai_suggestions`
*Purpose:* Stores AI-generated metadata suggestions from Agent 1 (Memory Curator). Supports independent status per suggestion (`pending`, `approved`, `rejected`) and individual or bulk caregiver review.

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `memory_id` | `uuid` | No | — | `REFERENCES public.memories(id) ON DELETE CASCADE` |
| `patient_id` | `uuid` | No | — | `REFERENCES public.patients(id) ON DELETE CASCADE` |
| `media_id` | `uuid` | Yes | `NULL` | `REFERENCES public.memory_media(id) ON DELETE SET NULL` (if suggestion targets a specific asset) |
| `provider` | `text` | No | `'gemini'` | — |
| `model` | `text` | No | — | e.g., `'gemini-2.5-flash'` |
| `suggestion_type` | `text` | No | `'metadata_bundle'` | `CHECK (suggestion_type IN ('title', 'caption', 'category', 'event_date', 'metadata_bundle'))` |
| `suggestion_json` | `jsonb` | No | — | Structured suggestion payload + `uncertainty_note` |
| `status` | `text` | No | `'pending'` | `CHECK (status IN ('pending', 'approved', 'rejected'))` |
| `reviewed_by` | `uuid` | Yes | `NULL` | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `reviewed_at` | `timestamptz` | Yes | `NULL` | — |
| `review_note` | `text` | Yes | `NULL` | Optional reason or caregiver edit note |
| `version` | `int` | No | `1` | Optimistic concurrency counter (`CHECK (version >= 1)`) |
| `created_at` | `timestamptz` | No | `now()` | — |
| `updated_at` | `timestamptz` | No | `now()` | Trigger `set_updated_at()` |

- **Indexes:**
  - `idx_memory_ai_suggestions_memory_id` on `(memory_id)`
  - `idx_memory_ai_suggestions_patient_status` on `(patient_id, status)` (optimizes "Pending Reviews" dashboard count)
- **RLS Policies:**
  - `SELECT`, `INSERT`, `UPDATE`: `public.has_patient_access(patient_id)`
  - `DELETE`: `public.is_patient_owner(patient_id)`
- **Deletion Behavior:** Cascades when `memories` is deleted.

---

### 5.4 `public.approval_audit_logs` *(Additional Justified Table)*
*Why this table is genuinely required:*  
Storing only `reviewed_by` and `reviewed_at` on `memory_ai_suggestions` overwrites history if a caregiver later edits or rejects a previously approved suggestion, and cannot group bulk approvals into a single auditable action. An append-only `approval_audit_logs` table provides an immutable record of **who** approved/rejected/edited **which** suggestion, **when**, and whether it was part of a **bulk batch** (`batch_id`).

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `suggestion_id` | `uuid` | No | — | `REFERENCES public.memory_ai_suggestions(id) ON DELETE CASCADE` |
| `memory_id` | `uuid` | No | — | `REFERENCES public.memories(id) ON DELETE CASCADE` |
| `patient_id` | `uuid` | No | — | `REFERENCES public.patients(id) ON DELETE CASCADE` |
| `actor_id` | `uuid` | No | — | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `action` | `text` | No | — | `CHECK (action IN ('approve', 'edit_and_approve', 'reject', 'bulk_approve', 'bulk_reject'))` |
| `previous_status` | `text` | No | — | `CHECK (previous_status IN ('pending', 'approved', 'rejected'))` |
| `new_status` | `text` | No | — | `CHECK (new_status IN ('pending', 'approved', 'rejected'))` |
| `batch_id` | `uuid` | Yes | `NULL` | Shared UUID for suggestions reviewed in the same bulk operation |
| `changes_json` | `jsonb` | No | `'{}'::jsonb` | Captures `{ before, after }` when caregiver edits AI text |
| `created_at` | `timestamptz` | No | `now()` | Immutable (no `updated_at`) |

- **Indexes:**
  - `idx_approval_audit_suggestion` on `(suggestion_id, created_at DESC)`
  - `idx_approval_audit_batch` on `(batch_id)` WHERE `batch_id IS NOT NULL`
- **RLS Policies:**
  - `SELECT`, `INSERT`: `public.has_patient_access(patient_id)`
  - `UPDATE`, `DELETE`: **Disallowed** (append-only audit log).

---

### 5.5 `public.memory_collections`
*Purpose:* Groups approved memories into themed collections for guided reminiscence sessions or AI memory videos.

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `patient_id` | `uuid` | No | — | `REFERENCES public.patients(id) ON DELETE CASCADE` |
| `title` | `text` | No | — | `CHECK (char_length(trim(title)) > 0 AND char_length(title) <= 160)` |
| `description` | `text` | Yes | `NULL` | — |
| `created_by` | `uuid` | No | — | `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `created_at` | `timestamptz` | No | `now()` | — |
| `updated_at` | `timestamptz` | No | `now()` | Trigger `set_updated_at()` |

- **Indexes:** `idx_memory_collections_patient_id` on `(patient_id)`
- **RLS Policies:** `SELECT`, `INSERT`, `UPDATE`, `DELETE`: `public.has_patient_access(patient_id)`

---

### 5.6 `public.collection_items`
*Purpose:* Many-to-many join table linking `memory_collections` and `memories` with explicit ordering.

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `collection_id` | `uuid` | No | — | `REFERENCES public.memory_collections(id) ON DELETE CASCADE` |
| `memory_id` | `uuid` | No | — | `REFERENCES public.memories(id) ON DELETE CASCADE` |
| `sort_order` | `int` | No | `0` | — |
| `created_at` | `timestamptz` | No | `now()` | — |

- **Constraints:** `UNIQUE (collection_id, memory_id)`
- **Indexes:** `idx_collection_items_collection_id` on `(collection_id, sort_order)`
- **RLS Policies:**
  - Check access via parent collection: `EXISTS (SELECT 1 FROM public.memory_collections c WHERE c.id = collection_id AND public.has_patient_access(c.patient_id))`.

---

### 5.7 `public.reminiscence_sessions`
*Purpose:* Records each patient reminiscence session (start/end time, status, and language mode).

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `patient_id` | `uuid` | No | — | `REFERENCES public.patients(id) ON DELETE CASCADE` |
| `started_by` | `uuid` | Yes | `NULL` | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `started_at` | `timestamptz` | No | `now()` | — |
| `ended_at` | `timestamptz` | Yes | `NULL` | `CHECK (ended_at IS NULL OR ended_at >= started_at)` |
| `status` | `text` | No | `'active'` | `CHECK (status IN ('active', 'paused', 'completed', 'cancelled'))` |
| `language` | `text` | No | `'en'` | `CHECK (language IN ('en', 'te', 'mixed'))` |
| `created_at` | `timestamptz` | No | `now()` | — |
| `updated_at` | `timestamptz` | No | `now()` | Trigger `set_updated_at()` |

- **Indexes:** `idx_reminiscence_sessions_patient_started` on `(patient_id, started_at DESC)`
- **RLS Policies:** `SELECT`, `INSERT`, `UPDATE`: `public.has_patient_access(patient_id)`; `DELETE`: `public.is_patient_owner(patient_id)`.

---

### 5.8 `public.session_activities`
*Purpose:* Records factual activity events during a session (which memory was viewed, audio played, or voice turn completed, and duration).

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `session_id` | `uuid` | No | — | `REFERENCES public.reminiscence_sessions(id) ON DELETE CASCADE` |
| `memory_id` | `uuid` | Yes | `NULL` | `REFERENCES public.memories(id) ON DELETE SET NULL` |
| `activity_type` | `text` | No | — | `CHECK (activity_type IN ('view_memory', 'listen_audio', 'voice_turn', 'watch_video'))` |
| `duration_seconds` | `int` | No | `0` | `CHECK (duration_seconds >= 0)` |
| `created_at` | `timestamptz` | No | `now()` | — |

- **Indexes:**
  - `idx_session_activities_session_id` on `(session_id)`
  - `idx_session_activities_memory_id` on `(memory_id)`
- **RLS Policies:**
  - `SELECT`, `INSERT`: `EXISTS (SELECT 1 FROM public.reminiscence_sessions s WHERE s.id = session_id AND public.has_patient_access(s.patient_id))`.

---

### 5.9 `public.caregiver_observations`
*Purpose:* Stores factual caregiver-entered notes for a session, strictly attributed to the caregiver author.

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `session_id` | `uuid` | No | — | `REFERENCES public.reminiscence_sessions(id) ON DELETE CASCADE` |
| `patient_id` | `uuid` | No | — | `REFERENCES public.patients(id) ON DELETE CASCADE` |
| `author_id` | `uuid` | No | — | `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `note` | `text` | No | — | `CHECK (char_length(trim(note)) > 0 AND char_length(note) <= 2000)` |
| `created_at` | `timestamptz` | No | `now()` | — |
| `updated_at` | `timestamptz` | No | `now()` | Trigger `set_updated_at()` |

- **Indexes:** `idx_caregiver_observations_session_id` on `(session_id)`
- **RLS Policies:**
  - `SELECT`, `INSERT`: `public.has_patient_access(patient_id)`
  - `UPDATE`, `DELETE`: `author_id = auth.uid() AND public.has_patient_access(patient_id)`

---

### 5.10 `public.video_jobs`
*Purpose:* Tracks asynchronous AI-generated memory video jobs (storyboard, provider job IDs, FFmpeg composition, caregiver review & approval).

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `patient_id` | `uuid` | No | — | `REFERENCES public.patients(id) ON DELETE CASCADE` |
| `collection_id` | `uuid` | Yes | `NULL` | `REFERENCES public.memory_collections(id) ON DELETE SET NULL` |
| `title` | `text` | No | — | `CHECK (char_length(trim(title)) > 0)` |
| `provider` | `text` | No | — | e.g., `'runway'`, `'veo'` |
| `status` | `text` | No | `'queued'` | `CHECK (status IN ('queued', 'planning', 'generating', 'composing', 'review', 'approved', 'rejected', 'completed', 'failed', 'cancelled'))` |
| `progress` | `int` | No | `0` | `CHECK (progress >= 0 AND progress <= 100)` |
| `is_ai_recreation` | `boolean` | No | `true` | Always `true` to enforce transparent AI labelling |
| `idempotency_key` | `text` | Yes | `NULL` | `UNIQUE` (prevents duplicate billing on retries) |
| `storyboard_json` | `jsonb` | Yes | `NULL` | Clip sequence, prompts, captions |
| `provider_job_ids` | `jsonb` | No | `'[]'::jsonb` | External provider tracking IDs |
| `output_path` | `text` | Yes | `NULL` | Storage path in `generated-video` bucket |
| `error_code` | `text` | Yes | `NULL` | Safe error code |
| `error_message` | `text` | Yes | `NULL` | Safe user-facing error message |
| `approved_by` | `uuid` | Yes | `NULL` | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `approved_at` | `timestamptz` | Yes | `NULL` | — |
| `created_by` | `uuid` | No | — | `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `created_at` | `timestamptz` | No | `now()` | — |
| `updated_at` | `timestamptz` | No | `now()` | Trigger `set_updated_at()` |

- **Indexes:** `idx_video_jobs_patient_status` on `(patient_id, status)`
- **RLS Policies:** `SELECT`, `INSERT`, `UPDATE`: `public.has_patient_access(patient_id)`; `DELETE`: `public.is_patient_owner(patient_id)`.

---

### 5.11 `public.recommendations`
*Purpose:* Stores optional activity recommendations generated by Agent 4 (Caregiver Insights) with their factual evidence basis and caregiver feedback.

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `patient_id` | `uuid` | No | — | `REFERENCES public.patients(id) ON DELETE CASCADE` |
| `basis_json` | `jsonb` | No | `'{}'::jsonb` | Factual session/category IDs used to generate suggestion |
| `recommendation_text` | `text` | No | — | `CHECK (char_length(trim(recommendation_text)) > 0)` |
| `status` | `text` | No | `'pending'` | `CHECK (status IN ('pending', 'accepted', 'dismissed', 'edited'))` |
| `acted_by` | `uuid` | Yes | `NULL` | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `acted_at` | `timestamptz` | Yes | `NULL` | — |
| `created_at` | `timestamptz` | No | `now()` | — |
| `updated_at` | `timestamptz` | No | `now()` | Trigger `set_updated_at()` |

- **Indexes:** `idx_recommendations_patient_status` on `(patient_id, status)`
- **RLS Policies:** `SELECT`, `INSERT`, `UPDATE`: `public.has_patient_access(patient_id)`; `DELETE`: `public.is_patient_owner(patient_id)`.

---

## 6. AI Suggestion Approval Workflow

```mermaid
stateDiagram-v2
    [*] --> pending : Agent 1 generates suggestion
    pending --> approved : Caregiver individual or bulk approve
    pending --> rejected : Caregiver individual or bulk reject
    approved --> rejected : Caregiver revokes approval
    rejected --> approved : Caregiver re-approves after edit

    note right of pending
        Never exposed to Patient Experience,
        Voice Companion, or Video Director
    end note

    note right of approved
        Updates memory fields (if selected)
        and logs entry in approval_audit_logs
    end note
```

### Workflow Safeguards
1. **Strict Grounding Gate:** Patient-facing queries (`MemoryViewerPage`, `VoiceCompanionPage`, `VideoDirector`) must filter strictly by `memories.approval_status = 'approved'`. Suggestions with `status = 'pending'` or `'rejected'` are never exposed as verified facts.
2. **Explicit Bulk Approval Only:**
   - Caregivers select specific suggestion IDs (`suggestion_ids: uuid[]`) in the UI and confirm an explicit bulk action.
   - The backend validates that every `suggestion_id` in the array belongs to the authorized `patient_id` and is currently in `'pending'` status (or expected `version`).
   - Bulk approval **never** blindly approves all suggestions for a memory or patient without explicit selection.
   - All items in a bulk operation share a generated `batch_id` in `approval_audit_logs`.
3. **Idempotency & Concurrency Control:**
   - Each suggestion carries a `version` integer. Updates check `WHERE id = :id AND version = :expected_version` and increment `version = version + 1`.
   - If two caregivers review the same suggestion simultaneously, the second request receives a `409 CONFLICT` rather than silently overwriting the first caregiver's edits.
   - Repeated identical approval requests (e.g., double-clicking "Approve" on an already-approved suggestion with no edits) are handled idempotently or rejected cleanly without creating duplicate audit noise.
4. **Memory-Level Approval Sync:**
   - Approving a suggestion applies the approved (or caregiver-edited) fields (`title`, `caption`, `category`, `event_date`) to the parent `memories` row and, upon caregiver confirmation, transitions `memories.approval_status` to `'approved'` with `approved_by` and `approved_at`.
   - Rejecting a suggestion updates `memory_ai_suggestions.status = 'rejected'` and records `reviewed_by` and `reviewed_at` without modifying verified fields on `memories`.

---

## 7. Storage Architecture Design

```mermaid
flowchart LR
    subgraph Client ["Frontend Browser"]
        Picker["File Picker & Client Thumbnailer"]
    end

    subgraph API ["FastAPI Backend"]
        AuthCheck["require_patient_access(patient_id)"]
        Validator["MIME, Extension & Size Validator"]
        Signer["Supabase Admin Storage Signer"]
    end

    subgraph Buckets ["Private Supabase Storage Buckets"]
        B1[("memory-originals<br/>(Photos, Videos, Audio)")]
        B2[("memory-thumbnails<br/>(WebP Previews)")]
        B3[("voice-recordings<br/>(Future Phase 4)")]
        B4[("generated-video / video-temp<br/>(Future Phase 5)")]
    end

    Picker -->|1. POST /memories/upload-intent| AuthCheck
    AuthCheck --> Validator --> Signer
    Signer -->|2. Short-lived Signed Upload URL| Picker
    Picker -->|3. Direct PUT binary| B1
    Picker -->|4. Direct PUT thumb| B2
    Picker -->|5. POST /memories confirm| API
```

### Phase 2 Active Buckets
1. **`memory-originals` (Private, `public = false`)**
   - **Path convention:** `patient/{patient_id}/memories/{memory_id}/{media_id}/original.{ext}`
   - **Allowed MIME types:**
     - Images: `image/jpeg`, `image/png`, `image/webp`
     - Audio: `audio/mpeg`, `audio/wav`, `audio/ogg`, `audio/mp4`, `audio/webm`
     - Video: `video/mp4`, `video/webm`, `video/quicktime`
   - **Size limit:** 50 MB (`52,428,800` bytes) per asset.
2. **`memory-thumbnails` (Private, `public = false`)**
   - **Path convention:** `patient/{patient_id}/memories/{memory_id}/{media_id}/thumb.webp`
   - **Allowed MIME types:** `image/webp`, `image/jpeg`
   - **Size limit:** 2 MB (`2,097,152` bytes).

### Future Phase Buckets (Documented for Phases 4 & 5)
- **`voice-recordings` (Private):** `patient/{patient_id}/sessions/{session_id}/{turn_id}.{ext}` (10 MB max).
- **`generated-video` (Private):** `patient/{patient_id}/videos/{job_id}/final.mp4` (100 MB max).
- **`video-temp` (Private, short retention):** `jobs/{job_id}/clips/clip-{order}.mp4`.

### Storage Security & Deletion Rules
- **Signed URLs Only:** Because all buckets are private, media is never served over public URLs. The backend issues short-lived signed read URLs (e.g., 15-minute TTL) only after verifying `has_patient_access(patient_id)`.
- **Storage RLS Policies on `storage.objects`:** Even though the backend mediates access via signed URLs, defense-in-depth RLS policies on `storage.objects` restrict direct client operations to `bucket_id IN ('memory-originals', 'memory-thumbnails')` where `(storage.foldername(name))[1] = 'patient'` and `public.has_patient_access((storage.foldername(name))[2]::uuid)`.
- **Safe Deletion:** Deleting a `memory_media` or `memories` record triggers backend removal of both `storage_path` and `thumbnail_path` from Supabase Storage so no orphaned personal media remains.

---

## 8. Migration Sequence & Rollout Plan

1. **Migration `002_memories_media_and_approvals.sql` (Phase 2 Core):**
   - Create `memories`, `memory_media`, `memory_ai_suggestions`, `approval_audit_logs`, `memory_collections`, and `collection_items`.
   - Attach `set_updated_at()` triggers, indexes, and RLS policies.
   - Provision private storage buckets `memory-originals` and `memory-thumbnails` with `storage.objects` RLS policies.
2. **Migration `003_sessions_videos_and_insights.sql` (Phases 4–6):**
   - Create `reminiscence_sessions`, `session_activities`, `caregiver_observations`, `video_jobs`, and `recommendations`.
   - Attach triggers, indexes, and RLS policies.
   - Provision `voice-recordings`, `generated-video`, and `video-temp` buckets.

*(Note: Keep `0001_placeholder.sql` untouched to avoid migration history divergence if already recorded remotely.)*

---

## 9. Testing Requirements for Phase 2 Implementation

When Phase 2 is implemented, the following tests must pass before moving to Phase 3:
1. **Cross-Tenant Isolation Tests (Backend + Direct RLS):**
   - Caregiver A cannot list, read, update, delete, or request upload/download signed URLs for Caregiver B's `memories`, `memory_media`, or `memory_ai_suggestions`.
2. **Multi-Media & Upload Lifecycle Tests:**
   - Creating one memory with multiple `memory_media` rows (image + audio + video) succeeds; deleting the parent memory cascades DB rows and removes storage objects.
   - Invalid MIME types or oversized files (>50 MB) are rejected at `/upload-intent` with `422 VALIDATION_ERROR`.
3. **Approval Workflow & Concurrency Tests:**
   - Individual approve/reject updates `status`, `reviewed_by`, `reviewed_at`, and writes to `approval_audit_logs`.
   - Bulk approve updates only the explicitly selected `suggestion_ids`, shares a `batch_id` in `approval_audit_logs`, and leaves unselected suggestions `pending`.
   - Stale `version` on concurrent approval returns `409 CONFLICT`.
   - Unapproved memories (`pending_review` / `rejected`) are excluded from patient-facing queries.

---

## 10. Open Questions & Assumptions

1. **Storage Bucket Provisioning:** Assumes the team will provision `memory-originals` and `memory-thumbnails` via SQL migration (`INSERT INTO storage.buckets`) or confirm their creation in the Supabase Dashboard before running Phase 2 tests.
2. **Thumbnail Generation:** Assumes client-side WebP thumbnail generation in the browser during upload (or optional backend fallback) to keep FastAPI memory usage low.
3. **Family Caregiver Delete Permissions:** Currently designed so `DELETE` on `memories` requires `is_patient_owner(patient_id)` while `family` caregivers can upload and review. Confirm if `family` caregivers should also be allowed to delete memories they created.
