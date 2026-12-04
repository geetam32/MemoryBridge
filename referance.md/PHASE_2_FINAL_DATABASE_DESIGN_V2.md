# MemoryBridge — Phase 2: Final Database & Storage Architecture Design (V2)

**Document Date:** 26 November 2026  
**Author:** Senior Software Architect  
**Project:** MemoryBridge (Temporary Working Name)  
**Status:** Revised Final Design (V2 — **Design-Only; No SQL or code changes executed**)

---

## 1. Summary of Corrections Made from V1

This V2 specification addresses all seven review findings from `PHASE_2_FINAL_DATABASE_DESIGN.md`:

| # | Review Finding | Correction Implemented in V2 |
|---|---|---|
| **1** | **Cross-patient relationship prevention** | Added `UNIQUE (id, patient_id)` on parent tables and **composite foreign keys** `(parent_id, patient_id)` on `memory_media`, `memory_ai_suggestions`, `collection_items`, `session_activities`, `caregiver_observations`, and `video_jobs`. Added `patient_id` to `collection_items` and `session_activities`. |
| **2** | **Separate memory-level vs. suggestion-level approval** | Decoupled `memory_ai_suggestions.status` from `memories.approval_status`. Approving a suggestion never automatically publishes a memory; an explicit caregiver memory-approval action (`POST /api/v1/memories/{id}/approve`) is required. |
| **3** | **`approval_audit_logs.actor_id` contradiction** | Changed `actor_id` to `uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL` and added `actor_label text NOT NULL` to preserve human-readable actor attribution if a user account is deleted. |
| **4** | **Audit log cascade deletion** | Removed `ON DELETE CASCADE` from `approval_audit_logs` foreign keys (`suggestion_id`, `memory_id`, `patient_id`). Switched to `ON DELETE SET NULL` plus immutable `target_id` / `memory_id_snapshot` / `patient_id_snapshot` columns so historical audit records survive deletions. |
| **5** | **Append-only protection against `service_role`** | Added a `BEFORE UPDATE OR DELETE` PostgreSQL trigger (`prevent_audit_log_mutation()`) that blocks mutations even from `service_role` (`bypassrls`), revoked `INSERT/UPDATE/DELETE` from `anon`/`authenticated`, and routed writes through a trusted `SECURITY DEFINER` function or backend-only insert. |
| **6** | **Complete upload lifecycle** | Documented all 8 stages: upload intent → patient access check → MIME/size validation → pending DB row + signed URL → direct upload → backend confirmation & object verification → DB status update → abandoned upload cleanup. |
| **7** | **Thumbnail MIME & path consistency** | Standardized `memory-thumbnails` to strictly `image/webp` matching `thumb.webp` (eliminating the `image/jpeg` vs `.webp` mismatch). |

---

## 2. Executive Summary

This document is the implementation-ready database and storage blueprint for **Phase 2** of MemoryBridge.

- **Verified Existing (Phase 1 — Unchanged):** `public.caregiver_profiles`, `public.patients`, `public.caregiver_patient_access`, functions `has_patient_access(uuid)`, `is_patient_owner(uuid)`, `set_updated_at()`, and triggers `on_auth_user_created` / `on_patient_created` in [001_auth_and_patients.sql](file:///f:/Projects/MemoryBridge-main/supabase/migrations/001_auth_and_patients.sql).
- **Proposed Phase 2 Core (Migration `002`):** `memories`, `memory_media`, `memory_ai_suggestions`, `approval_audit_logs`, `memory_collections`, `collection_items`, plus private storage buckets `memory-originals` and `memory-thumbnails`.
- **Proposed Future Phases (Migration `003`, Phases 4–6):** `reminiscence_sessions`, `session_activities`, `caregiver_observations`, `video_jobs`, `recommendations`, plus `voice-recordings`, `generated-video`, and `video-temp` buckets.

---

## 3. Complete Mermaid ER Diagram (V2)

```mermaid
erDiagram
    %% Existing Phase 1 Tables (Unchanged)
    auth_users ||--o| caregiver_profiles : "1:1"
    auth_users ||--o{ caregiver_patient_access : "has access"
    patients ||--o{ caregiver_patient_access : "authorized for"

    %% Phase 2 Core Tables
    patients ||--o{ memories : "owns"
    memories ||--o{ memory_media : "contains 1..N (composite FK)"
    memories ||--o{ memory_ai_suggestions : "has suggestions (composite FK)"
    memory_media ||--o{ memory_ai_suggestions : "optional target (composite FK)"
    memory_ai_suggestions ||--o{ approval_audit_logs : "audited (ON DELETE SET NULL)"
    memories ||--o{ approval_audit_logs : "audited (ON DELETE SET NULL)"

    patients ||--o{ memory_collections : "owns"
    memory_collections ||--o{ collection_items : "contains (composite FK)"
    memories ||--o{ collection_items : "included in (composite FK)"

    %% Future Phase Tables (Phases 4-6)
    patients ||--o{ reminiscence_sessions : "participates in"
    reminiscence_sessions ||--o{ session_activities : "logs (composite FK)"
    memories ||--o{ session_activities : "referenced in (composite FK)"
    reminiscence_sessions ||--o{ caregiver_observations : "annotated by (composite FK)"

    patients ||--o{ video_jobs : "generates"
    memory_collections ||--o{ video_jobs : "source (composite FK)"
    patients ||--o{ recommendations : "receives"

    memories {
        uuid id PK
        uuid patient_id FK
        text title
        text caption
        text category
        text approval_status
        uuid approved_by FK
    }

    memory_media {
        uuid id PK
        uuid memory_id FK
        uuid patient_id FK
        text media_type
        text storage_bucket
        text storage_path
        text thumbnail_path
        text mime_type
        bigint file_size_bytes
        text upload_status
    }

    memory_ai_suggestions {
        uuid id PK
        uuid memory_id FK
        uuid patient_id FK
        uuid media_id FK
        text suggestion_type
        jsonb suggestion_json
        text status
        uuid reviewed_by FK
        int version
    }

    approval_audit_logs {
        uuid id PK
        uuid patient_id FK
        uuid memory_id FK
        uuid suggestion_id FK
        uuid actor_id FK
        text actor_label
        text target_type
        uuid target_id
        text action
        uuid batch_id
    }

    collection_items {
        uuid id PK
        uuid collection_id FK
        uuid memory_id FK
        uuid patient_id FK
        int sort_order
    }
```

---

## 4. Memory & Media Relationship Diagram

```mermaid
flowchart LR
    M["memories<br/>id: mem-1 | patient_id: pat-1<br/>approval_status: pending_review -> approved (explicit)"]

    M -->|"FK (memory_id, patient_id)"| A1["memory_media #1<br/>type: image | status: uploaded<br/>memory-originals/.../original.jpg<br/>memory-thumbnails/.../thumb.webp"]
    M -->|"FK (memory_id, patient_id)"| A2["memory_media #2<br/>type: video | status: uploaded<br/>memory-originals/.../original.mp4"]
    M -->|"FK (memory_id, patient_id)"| A3["memory_media #3<br/>type: audio | status: uploaded<br/>memory-originals/.../original.mp3"]

    M -->|"FK (memory_id, patient_id)"| S1["memory_ai_suggestions #1<br/>type: title | status: approved"]
    M -->|"FK (memory_id, patient_id)"| S2["memory_ai_suggestions #2<br/>type: caption | status: pending"]
    M -->|"FK (memory_id, patient_id)"| S3["memory_ai_suggestions #3<br/>type: event_date | status: rejected"]

    S1 -.->|"logs to"| AUD["approval_audit_logs<br/>(immutable trigger-protected)"]
    M -.->|"logs explicit publish to"| AUD
```

---

## 5. Phase 2 Core Table Specifications (Migration `002`)

### 5.1 `public.memories`
*Purpose:* Logical memory container. Holds caregiver-verified metadata and the patient-facing `approval_status`.

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `patient_id` | `uuid` | No | — | `REFERENCES public.patients(id) ON DELETE CASCADE` |
| `title` | `text` | No | — | `CHECK (char_length(trim(title)) BETWEEN 1 AND 160)` |
| `caption` | `text` | Yes | `NULL` | `CHECK (caption IS NULL OR char_length(caption) <= 2000)` |
| `story_text` | `text` | Yes | `NULL` | Extended narrative |
| `category` | `text` | No | `'Family'` | `CHECK (category IN ('Family', 'Celebration', 'Travel', 'Daily life'))` |
| `event_date` | `date` | Yes | `NULL` | Structured date when known |
| `people_notes` | `text` | Yes | `NULL` | Caregiver-entered names/relationships only |
| `language` | `text` | No | `'en'` | `CHECK (language IN ('en', 'te', 'mixed'))` |
| `approval_status` | `text` | No | `'pending_review'` | `CHECK (approval_status IN ('pending_review', 'approved', 'rejected'))` |
| `approved_by` | `uuid` | Yes | `NULL` | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `approved_at` | `timestamptz` | Yes | `NULL` | — |
| `created_by` | `uuid` | No | — | `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `created_at` | `timestamptz` | No | `now()` | — |
| `updated_at` | `timestamptz` | No | `now()` | Trigger `set_updated_at()` |

- **Unique Constraints:** `UNIQUE (id, patient_id)` *(required target for composite FKs)*.
- **Indexes:** `idx_memories_patient_approval` on `(patient_id, approval_status)`, `idx_memories_patient_category` on `(patient_id, category)`.
- **RLS:** `SELECT, INSERT, UPDATE`: `public.has_patient_access(patient_id)`; `DELETE`: `public.is_patient_owner(patient_id)`.
- **Deletion:** Cascades to `memory_media`, `memory_ai_suggestions`, `collection_items`; sets `NULL` on `approval_audit_logs.memory_id` and `session_activities.memory_id`.

---

### 5.2 `public.memory_media`
*Purpose:* Stores individual media assets (photos, videos, audio) belonging to a memory.

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `memory_id` | `uuid` | No | — | Part of composite FK |
| `patient_id` | `uuid` | No | — | Part of composite FK |
| `media_type` | `text` | No | — | `CHECK (media_type IN ('image', 'video', 'audio'))` |
| `storage_bucket` | `text` | No | `'memory-originals'` | `CHECK (storage_bucket IN ('memory-originals'))` |
| `storage_path` | `text` | No | — | `UNIQUE`, `CHECK (char_length(trim(storage_path)) > 0)` |
| `thumbnail_bucket` | `text` | Yes | `NULL` | `CHECK (thumbnail_bucket IS NULL OR thumbnail_bucket = 'memory-thumbnails')` |
| `thumbnail_path` | `text` | Yes | `NULL` | `UNIQUE` when not null |
| `original_filename` | `text` | No | — | `CHECK (char_length(trim(original_filename)) > 0)` |
| `mime_type` | `text` | No | — | Validated against strict allowlist |
| `file_size_bytes` | `bigint` | No | — | `CHECK (file_size_bytes > 0 AND file_size_bytes <= 52428800)` |
| `upload_status` | `text` | No | `'pending'` | `CHECK (upload_status IN ('pending', 'uploaded', 'failed'))` |
| `alt_text` | `text` | Yes | `NULL` | Accessibility description |
| `sort_order` | `int` | No | `0` | — |
| `metadata` | `jsonb` | No | `'{}'::jsonb` | `width`, `height`, `duration_seconds`, etc. |
| `created_by` | `uuid` | No | — | `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `created_at` | `timestamptz` | No | `now()` | — |
| `updated_at` | `timestamptz` | No | `now()` | Trigger `set_updated_at()` |

- **Foreign Keys:**
  - `FOREIGN KEY (memory_id, patient_id) REFERENCES public.memories(id, patient_id) ON DELETE CASCADE` *(prevents cross-patient attachment)*.
- **Unique Constraints:** `UNIQUE (id, memory_id, patient_id)` *(for optional `memory_ai_suggestions.media_id` composite FK)*.
- **Indexes:** `idx_memory_media_memory_order` on `(memory_id, sort_order)`, `idx_memory_media_pending_cleanup` on `(upload_status, created_at)` WHERE `upload_status = 'pending'`.
- **RLS:** `SELECT, INSERT, UPDATE, DELETE`: `public.has_patient_access(patient_id)`.

---

### 5.3 `public.memory_ai_suggestions`
*Purpose:* Stores unverified AI suggestions from Agent 1 (Memory Curator). Each suggestion has its own independent lifecycle.

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `memory_id` | `uuid` | No | — | Part of composite FK |
| `patient_id` | `uuid` | No | — | Part of composite FK |
| `media_id` | `uuid` | Yes | `NULL` | Optional asset reference |
| `provider` | `text` | No | `'gemini'` | — |
| `model` | `text` | No | — | e.g., `'gemini-2.5-flash'` |
| `suggestion_type` | `text` | No | `'metadata_bundle'` | `CHECK (suggestion_type IN ('title', 'caption', 'category', 'event_date', 'metadata_bundle'))` |
| `suggestion_json` | `jsonb` | No | — | Proposed value(s) + `uncertainty_note` |
| `status` | `text` | No | `'pending'` | `CHECK (status IN ('pending', 'approved', 'rejected'))` |
| `reviewed_by` | `uuid` | Yes | `NULL` | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `reviewed_at` | `timestamptz` | Yes | `NULL` | — |
| `review_note` | `text` | Yes | `NULL` | — |
| `version` | `int` | No | `1` | `CHECK (version >= 1)` (optimistic concurrency) |
| `created_at` | `timestamptz` | No | `now()` | — |
| `updated_at` | `timestamptz` | No | `now()` | Trigger `set_updated_at()` |

- **Foreign Keys:**
  - `FOREIGN KEY (memory_id, patient_id) REFERENCES public.memories(id, patient_id) ON DELETE CASCADE`
  - `FOREIGN KEY (media_id, memory_id, patient_id) REFERENCES public.memory_media(id, memory_id, patient_id) ON DELETE SET NULL (media_id)` *(PostgreSQL 15+ column-level `SET NULL` preserves `memory_id` and `patient_id`)*.
- **Indexes:** `idx_suggestions_memory_id` on `(memory_id)`, `idx_suggestions_patient_status` on `(patient_id, status)`.
- **RLS:** `SELECT, INSERT, UPDATE`: `public.has_patient_access(patient_id)`; `DELETE`: `public.is_patient_owner(patient_id)`.

---

### 5.4 `public.approval_audit_logs`
*Purpose:* Immutable, append-only audit trail for both **suggestion-level** (individual & bulk) and **memory-level** approval decisions.

| Column | Type | Nullable | Default | Constraints |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `patient_id` | `uuid` | Yes | `NULL` | `REFERENCES public.patients(id) ON DELETE SET NULL` |
| `patient_id_snapshot` | `uuid` | No | — | Immutable copy of `patient_id` |
| `memory_id` | `uuid` | Yes | `NULL` | `REFERENCES public.memories(id) ON DELETE SET NULL` |
| `memory_id_snapshot` | `uuid` | No | — | Immutable copy of `memory_id` |
| `suggestion_id` | `uuid` | Yes | `NULL` | `REFERENCES public.memory_ai_suggestions(id) ON DELETE SET NULL` |
| `target_type` | `text` | No | — | `CHECK (target_type IN ('memory', 'suggestion'))` |
| `target_id` | `uuid` | No | — | Immutable ID of the reviewed memory or suggestion |
| `actor_id` | `uuid` | Yes | `NULL` | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `actor_label` | `text` | No | `''` | Snapshot of caregiver display name/email at review time |
| `action` | `text` | No | — | `CHECK (action IN ('approve_suggestion', 'edit_and_approve_suggestion', 'reject_suggestion', 'bulk_approve_suggestions', 'bulk_reject_suggestions', 'approve_memory', 'reject_memory'))` |
| `previous_status` | `text` | No | — | Previous status string |
| `new_status` | `text` | No | — | New status string |
| `batch_id` | `uuid` | Yes | `NULL` | Shared UUID for bulk operations |
| `changes_json` | `jsonb` | No | `'{}'::jsonb` | `{ before, after }` snapshot |
| `created_at` | `timestamptz` | No | `now()` | Immutable timestamp |

- **Indexes:** `idx_audit_patient_created` on `(patient_id_snapshot, created_at DESC)`, `idx_audit_target` on `(target_type, target_id, created_at DESC)`, `idx_audit_batch` on `(batch_id)` WHERE `batch_id IS NOT NULL`.
- **Append-Only Database Protection (Defense-in-Depth):**
  1. **Trigger:** `BEFORE UPDATE OR DELETE ON public.approval_audit_logs` executes `public.prevent_audit_log_mutation()`, which raises an exception. This blocks accidental updates/deletes **even from `service_role`** (`bypassrls`).
  2. **Table Privileges:** `REVOKE UPDATE, DELETE ON public.approval_audit_logs FROM anon, authenticated, service_role;` and `REVOKE INSERT ON public.approval_audit_logs FROM anon, authenticated;` so clients cannot forge audit rows directly via PostgREST.
  3. **Trusted Write Path:** Backend inserts via `service_role` (or a `SECURITY DEFINER` RPC `public.record_approval_audit(...)`).
  4. **RLS:** `SELECT` allowed for `public.has_patient_access(patient_id)`.

---

### 5.5 `public.memory_collections` & `public.collection_items`
- **`public.memory_collections`:** `id (uuid PK)`, `patient_id (uuid FK -> patients)`, `title`, `description`, `created_by`, `created_at`, `updated_at`. Includes `UNIQUE (id, patient_id)`.
- **`public.collection_items`:** `id (uuid PK)`, `collection_id (uuid)`, `memory_id (uuid)`, `patient_id (uuid)`, `sort_order (int default 0)`, `created_at`.
  - `UNIQUE (collection_id, memory_id)`
  - `FOREIGN KEY (collection_id, patient_id) REFERENCES public.memory_collections(id, patient_id) ON DELETE CASCADE`
  - `FOREIGN KEY (memory_id, patient_id) REFERENCES public.memories(id, patient_id) ON DELETE CASCADE`
  - RLS on both: `public.has_patient_access(patient_id)`.

---

## 6. Future Phase Table Specifications (Migration `003`, Phases 4–6)

Documented separately for Phases 4–6; **not part of Phase 2 migration**:

1. **`public.reminiscence_sessions`:**
   - `id (uuid PK)`, `patient_id (uuid FK -> patients)`, `started_by`, `started_at`, `ended_at`, `status ('active'|'paused'|'completed'|'cancelled')`, `language ('en'|'te'|'mixed')`, `created_at`, `updated_at`.
   - `UNIQUE (id, patient_id)`. RLS: `has_patient_access(patient_id)` (`DELETE`: `is_patient_owner(patient_id)`).
2. **`public.session_activities`:**
   - `id (uuid PK)`, `session_id (uuid)`, `memory_id (uuid NULL)`, `patient_id (uuid)`, `activity_type`, `duration_seconds`, `created_at`.
   - `FOREIGN KEY (session_id, patient_id) REFERENCES public.reminiscence_sessions(id, patient_id) ON DELETE CASCADE`
   - `FOREIGN KEY (memory_id, patient_id) REFERENCES public.memories(id, patient_id) ON DELETE SET NULL (memory_id)`
   - RLS: `has_patient_access(patient_id)`.
3. **`public.caregiver_observations`:**
   - `id (uuid PK)`, `session_id (uuid)`, `patient_id (uuid)`, `author_id (uuid FK -> auth.users)`, `note`, `created_at`, `updated_at`.
   - `FOREIGN KEY (session_id, patient_id) REFERENCES public.reminiscence_sessions(id, patient_id) ON DELETE CASCADE`
   - RLS: `SELECT, INSERT`: `has_patient_access(patient_id)`; `UPDATE, DELETE`: `author_id = auth.uid() AND has_patient_access(patient_id)`.
4. **`public.video_jobs`:**
   - `id (uuid PK)`, `patient_id (uuid FK -> patients)`, `collection_id (uuid NULL)`, `title`, `provider`, `status`, `progress`, `is_ai_recreation (true)`, `idempotency_key (UNIQUE)`, `storyboard_json`, `provider_job_ids`, `output_path`, `error_code`, `error_message`, `approved_by`, `approved_at`, `created_by`, `created_at`, `updated_at`.
   - `FOREIGN KEY (collection_id, patient_id) REFERENCES public.memory_collections(id, patient_id) ON DELETE SET NULL (collection_id)`.
   - RLS: `has_patient_access(patient_id)` (`DELETE`: `is_patient_owner(patient_id)`).
5. **`public.recommendations`:**
   - `id (uuid PK)`, `patient_id (uuid FK -> patients)`, `basis_json`, `recommendation_text`, `status`, `acted_by`, `acted_at`, `created_at`, `updated_at`.
   - RLS: `has_patient_access(patient_id)` (`DELETE`: `is_patient_owner(patient_id)`).

---

## 7. Decoupled Approval Workflow (V2)

```mermaid
stateDiagram-v2
    state "Suggestion Lifecycle (memory_ai_suggestions)" as Sug {
        [*] --> s_pending : AI generates suggestion
        s_pending --> s_approved : Individual or Bulk Approve
        s_pending --> s_rejected : Individual or Bulk Reject
        s_approved --> s_rejected : Caregiver revokes
        s_rejected --> s_approved : Caregiver re-approves
    }

    state "Memory Lifecycle (memories.approval_status)" as Mem {
        [*] --> m_pending : Memory created (pending_review)
        m_pending --> m_approved : Explicit Caregiver Publish/Approve
        m_pending --> m_rejected : Explicit Caregiver Reject
        m_approved --> m_rejected : Caregiver unpublishes
    }

    Sug --> Mem : Approved suggestion fields copied to memory draft;<br/>DOES NOT auto-approve memory!
```

### Key Rules
1. **Two Distinct Gates:**
   - **Suggestion Approval** (`POST /api/v1/suggestions/{id}/approve` or `POST /api/v1/suggestions/bulk-approve`): Verifies `version`, updates `memory_ai_suggestions.status = 'approved'`, optionally copies approved fields onto `memories`, and inserts an `approval_audit_logs` record. **`memories.approval_status` remains `'pending_review'`.**
   - **Memory Approval** (`POST /api/v1/memories/{id}/approve`): Explicit caregiver confirmation that transitions `memories.approval_status = 'approved'`, sets `approved_by` / `approved_at`, and logs `'approve_memory'` in `approval_audit_logs`. Only then does the memory become visible in Patient Mode, Voice Companion, and Video Director.
2. **Bulk Approval Safeguards:**
   - Accepts an explicit list `items: [{ suggestion_id, version }]` (never a wildcard).
   - Validates every ID belongs to the authorized `patient_id` inside a single DB transaction.
   - Assigns a shared `batch_id` in `approval_audit_logs`.
   - Rejects stale `version` with `409 CONFLICT` to prevent concurrent overwrites.

---

## 8. Storage Architecture & Complete Upload Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Caregiver
    participant FE as React Frontend
    participant API as FastAPI Backend
    participant DB as PostgreSQL (memory_media)
    participant ST as Supabase Storage (Private)

    Caregiver->>FE: Select file(s) & click Upload
    FE->>API: POST /api/v1/memories/upload-intent<br/>(patient_id, memory_id, filename, mime, size, has_thumb)
    API->>API: 1. require_patient_access(patient_id)<br/>2. Validate MIME allowlist & size <= 50MB
    API->>DB: Insert memory_media (upload_status='pending')
    API->>ST: create_signed_upload_url(original_path & thumb_path)
    ST-->>API: Signed upload URLs (short-lived)
    API-->>FE: 201 { media_id, upload_url, thumb_upload_url }

    FE->>ST: PUT binary file to upload_url
    opt Has WebP Thumbnail
        FE->>ST: PUT thumb.webp to thumb_upload_url
    end

    FE->>API: POST /api/v1/memories/{memory_id}/media/{media_id}/confirm
    API->>ST: Verify object exists & check metadata
    alt Object verified
        API->>DB: Update upload_status='uploaded'
        API-->>FE: 200 MemoryMediaRead
    else Object missing / invalid
        API->>DB: Update upload_status='failed'
        API-->>FE: 400 UPLOAD_VERIFICATION_FAILED
    end
```

### Bucket Specifications (Phase 2)
| Bucket | Visibility | Allowed MIME Types | Max Size | Consistent Path Convention |
|---|---|---|---|---|
| `memory-originals` | **Private** | `image/jpeg`, `image/png`, `image/webp`, `audio/mpeg`, `audio/wav`, `audio/ogg`, `audio/mp4`, `audio/webm`, `video/mp4`, `video/webm`, `video/quicktime` | 50 MB | `patient/{patient_id}/memories/{memory_id}/{media_id}/original.{ext}` |
| `memory-thumbnails` | **Private** | `image/webp` *(strictly WebP)* | 2 MB | `patient/{patient_id}/memories/{memory_id}/{media_id}/thumb.webp` |

### Abandoned Upload Cleanup Strategy
1. Any `memory_media` row starts with `upload_status = 'pending'`.
2. If the browser closes mid-upload or fails to call `/confirm`, a scheduled cleanup sweep (run periodically by the backend worker or pg_cron / maintenance endpoint) selects rows where `upload_status = 'pending' AND created_at < now() - interval '1 hour'`.
3. For each stale row, the backend removes any partial object from `memory-originals` and `memory-thumbnails`, then marks the row `upload_status = 'failed'` (or deletes the stale pending row).
4. Patient-facing and curator queries strictly filter `upload_status = 'uploaded'`.

---

## 9. Migration Sequence & Testing Requirements

### Migration Sequence
1. **`002_memories_media_and_approvals.sql`:**
   - Tables: `memories`, `memory_media`, `memory_ai_suggestions`, `approval_audit_logs`, `memory_collections`, `collection_items`.
   - Composite FKs, indexes, `set_updated_at()` triggers, `prevent_audit_log_mutation()` trigger, privilege revocations, RLS policies, and `memory-originals` / `memory-thumbnails` buckets + `storage.objects` RLS.
2. **`003_sessions_videos_and_insights.sql` (Phases 4–6):**
   - Tables: `reminiscence_sessions`, `session_activities`, `caregiver_observations`, `video_jobs`, `recommendations` + future buckets.

### Phase 2 Verification Checklist
- **Cross-patient FK tests:** Attempting to insert a `memory_media`, `memory_ai_suggestions`, or `collection_items` row linking `patient_id = B` with a parent `memories`/`memory_collections` row belonging to `patient_id = A` fails at PostgreSQL constraint level.
- **Audit immutability tests:** Attempting `UPDATE` or `DELETE` on `approval_audit_logs` fails even when executed using `service_role`.
- **Approval separation tests:** Approving a suggestion leaves `memories.approval_status = 'pending_review'` until explicit memory approval is invoked.
- **Upload lifecycle tests:** Unconfirmed uploads remain `'pending'` and are excluded from queries; confirmed uploads verify object presence; stale pending uploads are cleaned up.
