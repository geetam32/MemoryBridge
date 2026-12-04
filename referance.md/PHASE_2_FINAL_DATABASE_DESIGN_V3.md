# MemoryBridge — Phase 2: Final Database & Storage Architecture Design (V3)

**Document Date:** 26 November 2026  
**Author:** Senior Software Architect  
**Project:** MemoryBridge (Temporary Working Name)  
**Status:** Final Design V3 (**Design-Only — No SQL generated, no code or database changes made**)

---

## 1. Summary of Refinements from V2 to V3

This V3 specification preserves all approved V2 architecture decisions and incorporates **only** the four requested refinements:

| # | Refinement Area | V2 Gap | V3 Resolution |
|---|---|---|---|
| **1** | **Audit relationship integrity** | `approval_audit_logs` used separate single-column FKs for `suggestion_id`, `memory_id`, and `patient_id`, allowing mismatched cross-patient/cross-memory references. | Added `UNIQUE (id, memory_id, patient_id)` on `memory_ai_suggestions` and composite FKs on `approval_audit_logs` tying `(memory_id, patient_id)` to `memories` and `(suggestion_id, memory_id, patient_id)` to `memory_ai_suggestions` (with column-level `ON DELETE SET NULL` and immutable snapshot columns). |
| **2** | **Server-side upload verification** | Confirmation step only checked object existence and trusted client-supplied MIME/size from upload-intent. | Defined a zero-trust confirmation pipeline: backend verifies actual object existence, reads actual stored byte size, validates server-observed Content-Type and file magic bytes, overwrites DB `mime_type`/`file_size_bytes` with verified values, and deletes invalid objects on failure. |
| **3** | **Audit actor information** | `actor_label` defaulted to `''` (empty string) and lacked distinction between human caregivers and system actors. | Added `actor_type` (`caregiver` \| `system`), enforced non-empty trimmed `actor_label`, required `actor_id` for `caregiver` inserts (`NULL` allowed after user deletion via `ON DELETE SET NULL`), and preserved `actor_label` + `actor_type` snapshots permanently. |
| **4** | **Caregiver permission matrix** | Did not explicitly separate `owner` vs. delegated `family` caregiver permissions for suggestion review, memory publishing, and deletion. | Defined a complete role-based permission matrix distinguishing `owner` and `family` across viewing, uploading, editing, suggestion approval, memory publishing, and deletion, enforced consistently in both FastAPI dependencies and RLS. |

---

## 2. Executive Summary

- **Preserved Phase 1 Foundation (Unchanged):** `caregiver_profiles`, `patients`, `caregiver_patient_access`, helper functions `has_patient_access` and `is_patient_owner`, and existing triggers in [001_auth_and_patients.sql](file:///f:/Projects/MemoryBridge-main/supabase/migrations/001_auth_and_patients.sql).
- **Phase 2 Core Scope (Migration `002`):** `memories`, `memory_media`, `memory_ai_suggestions`, `approval_audit_logs`, `memory_collections`, `collection_items`, plus private storage buckets `memory-originals` and `memory-thumbnails`.
- **Future Phases Scope (Migration `003`, Phases 4–6):** `reminiscence_sessions`, `session_activities`, `caregiver_observations`, `video_jobs`, and `recommendations` remain documented separately for later phases.

---

## 3. Updated Relationship & Integrity Diagram (V3)

```mermaid
erDiagram
    %% Phase 1 (Unchanged)
    auth_users ||--o| caregiver_profiles : "1:1"
    auth_users ||--o{ caregiver_patient_access : "role: owner | family"
    patients ||--o{ caregiver_patient_access : "authorized for"

    %% Phase 2 Core (Composite FK Integrity)
    patients ||--o{ memories : "owns"
    memories ||--o{ memory_media : "FK (memory_id, patient_id)"
    memories ||--o{ memory_ai_suggestions : "FK (memory_id, patient_id)"
    memory_media ||--o{ memory_ai_suggestions : "optional FK (media_id, memory_id, patient_id)"

    %% Audit Integrity (Composite FKs + ON DELETE SET NULL + Snapshots)
    memories ||--o{ approval_audit_logs : "FK (memory_id, patient_id) SET NULL"
    memory_ai_suggestions ||--o{ approval_audit_logs : "FK (suggestion_id, memory_id, patient_id) SET NULL"

    patients ||--o{ memory_collections : "owns"
    memory_collections ||--o{ collection_items : "FK (collection_id, patient_id)"
    memories ||--o{ collection_items : "FK (memory_id, patient_id)"

    memories {
        uuid id PK
        uuid patient_id FK
        text title
        text approval_status
        uuid approved_by FK
    }

    memory_ai_suggestions {
        uuid id PK
        uuid memory_id FK
        uuid patient_id FK
        uuid media_id FK
        text status
        int version
    }

    approval_audit_logs {
        uuid id PK
        uuid patient_id FK
        uuid memory_id FK
        uuid suggestion_id FK
        uuid patient_id_snapshot
        uuid memory_id_snapshot
        text target_type
        uuid target_id
        text actor_type
        uuid actor_id FK
        text actor_label
        text action
        uuid batch_id
    }
```

---

## 4. Refinement 1 & 3: `approval_audit_logs` Integrity & Actor Design

### 4.1 Composite Constraints Added to Parent Tables
To support strict cross-entity integrity in `approval_audit_logs`:
- **`memories`:** Retains composite unique key `(id, patient_id)`.
- **`memory_ai_suggestions`:** Adds composite unique key `(id, memory_id, patient_id)`.

### 4.2 Updated `approval_audit_logs` Specification

| Field | Data Type | Nullable | Default / Rule | Integrity & Audit Purpose |
|---|---|---|---|---|
| `id` | UUID | No | Generated UUID | Primary key |
| `patient_id` | UUID | Yes | `ON DELETE SET NULL` | FK to `patients(id)` |
| `memory_id` | UUID | Yes | `ON DELETE SET NULL` | Part of composite FK to `memories(id, patient_id)` |
| `suggestion_id` | UUID | Yes | `ON DELETE SET NULL` | Part of composite FK to `memory_ai_suggestions(id, memory_id, patient_id)` |
| `patient_id_snapshot` | UUID | No | Immutable | Preserves patient UUID even if `patient_id` becomes `NULL` |
| `memory_id_snapshot` | UUID | No | Immutable | Preserves memory UUID even if `memory_id` becomes `NULL` |
| `target_type` | Text | No | `'memory'` \| `'suggestion'` | Identifies whether action targeted a memory or an AI suggestion |
| `target_id` | UUID | No | Immutable | Original UUID of the memory or suggestion |
| `actor_type` | Text | No | `'caregiver'` \| `'system'` | Distinguishes human caregivers from automated system jobs |
| `actor_id` | UUID | Yes | `ON DELETE SET NULL` | FK to `auth.users(id)`; `NULL` for `'system'` or after user deletion |
| `actor_label` | Text | No | Non-empty trimmed string | Caregiver display name/email snapshot, or system worker identifier |
| `action` | Text | No | Controlled enum | `approve_suggestion`, `edit_and_approve_suggestion`, `reject_suggestion`, `bulk_approve_suggestions`, `bulk_reject_suggestions`, `approve_memory`, `reject_memory` |
| `previous_status` | Text | No | Non-empty string | Prior state before transition |
| `new_status` | Text | No | Non-empty string | Resulting state after transition |
| `batch_id` | UUID | Yes | `NULL` | Shared UUID grouping all rows in a bulk review operation |
| `changes_json` | JSONB | No | Empty JSON object | `{ before, after }` field-level diff |
| `created_at` | Timestamp | No | Current UTC time | Immutable creation timestamp |

### 4.3 Relationship & Actor Integrity Rules
1. **Same-Relationship Composite Foreign Keys:**
   - `(memory_id, patient_id)` references `memories(id, patient_id)` using column-level `ON DELETE SET NULL (memory_id)` so deleting a memory sets `memory_id` to `NULL` without clearing `patient_id`.
   - `(suggestion_id, memory_id, patient_id)` references `memory_ai_suggestions(id, memory_id, patient_id)` using column-level `ON DELETE SET NULL (suggestion_id)`. Under PostgreSQL `MATCH SIMPLE`, when `suggestion_id` is `NULL` (for `target_type = 'memory'` or after suggestion deletion), the constraint passes; when `suggestion_id` is present, it **guarantees** the suggestion, memory, and patient belong to the same hierarchy.
2. **Target Consistency:**
   - When `target_type = 'memory'`, `suggestion_id` must always be `NULL`.
   - When `target_type = 'suggestion'`, the trusted write path requires `suggestion_id` to be non-null at insert time (subsequent suggestion deletion sets `suggestion_id` to `NULL` while preserving `target_id`).
3. **Actor Validation:**
   - `actor_label` must satisfy `char_length(trim(actor_label)) > 0` (empty strings rejected).
   - When `actor_type = 'caregiver'`, the insert path requires `actor_id` to be non-null and populates `actor_label` from the caregiver's verified display name (falling back to their verified email if display name is blank).
   - When `actor_type = 'system'`, `actor_id` must be `NULL` and `actor_label` must identify the system process (e.g., `system:memory-curator`).
   - Deleting an `auth.users` account sets `actor_id` to `NULL` while preserving `actor_type` and `actor_label` permanently.
4. **Append-Only Protection:**
   - Preserves V2's `BEFORE UPDATE OR DELETE` trigger blocking mutations even from `service_role`, plus table privilege revocations from `anon` and `authenticated`.

---

## 5. Refinement 2: Zero-Trust Server-Side Upload Verification

Frontend-supplied `mime_type` and `file_size_bytes` during `upload-intent` are treated **strictly as unverified hints** for path generation and early rejection. Final acceptance depends entirely on server-side inspection.

```mermaid
sequenceDiagram
    autonumber
    actor Caregiver
    participant FE as Frontend
    participant API as FastAPI Backend
    participant DB as PostgreSQL (memory_media)
    participant ST as Supabase Storage (Private)

    Caregiver->>FE: Select file & upload
    FE->>API: POST /api/v1/memories/upload-intent<br/>(untrusted filename, mime hint, size hint)
    API->>API: Validate caregiver access + hint allowlist
    API->>DB: Insert memory_media (upload_status='pending')
    API->>ST: Generate short-lived signed upload URLs
    API-->>FE: 201 { media_id, upload_url, thumb_upload_url }

    FE->>ST: Direct PUT binary to signed URL(s)
    FE->>API: POST /api/v1/memories/{memory_id}/media/{media_id}/confirm

    API->>DB: Verify media row belongs to (memory_id, patient_id) & status='pending'
    API->>ST: Fetch stored object metadata (existence, actual size, content-type)
    API->>ST: Read leading magic bytes (header range)

    alt Valid object, size <= limit, magic bytes match allowlist & media_type
        API->>DB: Update upload_status='uploaded' + verified mime_type & file_size_bytes
        API-->>FE: 200 Verified MemoryMediaRead
    else Missing, oversized, or spoofed MIME / magic bytes
        API->>ST: Delete invalid/untrusted object(s) from Storage
        API->>DB: Update upload_status='failed' + safe failure reason
        API-->>FE: 422 / 400 UPLOAD_VERIFICATION_FAILED
    end
```

### Verification & Failure-Handling Rules
1. **Ownership & State Check:** Confirm the authenticated caregiver has upload permission for `patient_id`, the `memory_media` row belongs to `(memory_id, patient_id)`, and `upload_status` is `'pending'`.
2. **Actual Existence & Size:** Backend queries Supabase Storage metadata using `service_role`. If the object is absent or its **actual stored size** is `<= 0` or exceeds `50 MB` (`memory-originals`) / `2 MB` (`memory-thumbnails`), verification fails.
3. **Magic-Byte & Content-Type Inspection:** Backend inspects the leading header bytes of the stored object to determine its true file signature (JPEG, PNG, WebP, MP4, QuickTime, WebM, MP3, WAV, OGG, M4A). The detected type must:
   - Be in the bucket's strict allowlist (`image/webp` only for `memory-thumbnails`).
   - Match the declared `media_type` (`image`, `video`, `audio`).
4. **Authoritative DB Update:** On success, `memory_media.mime_type` and `memory_media.file_size_bytes` are updated with the **server-verified** values (overwriting the initial client hints), and `upload_status` transitions to `'uploaded'`.
5. **Failure & Cleanup:** On any verification failure (or thumbnail verification failure when a thumbnail was declared), the backend immediately deletes the untrusted object(s) from Supabase Storage, sets `upload_status = 'failed'`, and returns a safe error code without exposing storage internals.
6. **Abandoned Uploads:** Unconfirmed `'pending'` rows older than 1 hour are swept periodically, any partial storage objects are removed, and the rows are marked `'failed'`.

---

## 6. Refinement 4: Caregiver Permission Matrix (`owner` vs. `family`)

Reuses `caregiver_patient_access.role` (`'owner'` | `'family'`) and `status = 'active'` from Phase 1 without adding new role tables.

```mermaid
flowchart TD
    Req["Authenticated Caregiver Request"] --> Active{"Active access in<br/>caregiver_patient_access?"}
    Active -->|No| Deny404["404 PATIENT_NOT_FOUND"]
    Active -->|Yes| Op{"Requested Operation"}

    Op -->|"View memories / media / audit logs"| Allow["Allowed (owner & family)<br/>Backend: require_patient_access<br/>RLS: has_patient_access()"]
    Op -->|"Upload media / edit draft / create collection"| Allow
    Op -->|"Approve or reject AI suggestions (individual/bulk)"| Allow

    Op -->|"Publish / approve / reject memory for patient view"| OwnerCheck{"role == 'owner'?"}
    Op -->|"Delete memory / media / collection"| OwnerCheck
    Op -->|"Invite or revoke caregivers"| OwnerCheck

    OwnerCheck -->|Yes| AllowOwner["Allowed (owner only)<br/>Backend: require_patient_owner<br/>RLS: is_patient_owner()"]
    OwnerCheck -->|No| Deny403["403 FORBIDDEN_PATIENT"]
```

### Complete Permission Matrix

| Capability | `owner` | `family` (Delegated) | Backend Dependency | PostgreSQL RLS Policy |
|---|---|---|---|---|
| View patient profile, memories, media, collections | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| View AI suggestions & approval audit logs | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| Create draft memories & upload media (`upload-intent` / `confirm`) | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| Edit memory draft metadata & manage collection items | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| Approve / edit / reject AI suggestions (individual & bulk) | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| **Publish / approve / reject memory for patient experience** | ✅ Yes | ❌ No | `require_patient_owner` | `is_patient_owner(patient_id)` *(enforced on status change)* |
| **Delete memories, media assets, or collections** | ✅ Yes | ❌ No | `require_patient_owner` | `is_patient_owner(patient_id)` |
| **Manage caregiver access (invite, change role, revoke)** | ✅ Yes | ❌ No | `require_patient_owner` | `is_patient_owner(patient_id)` |

### Enforcement Notes
- **Why `family` cannot publish or delete:** Delegated family members can actively help gather photos and curate/review AI suggestions, while the primary `owner` retains final gatekeeping authority over what becomes visible to the patient and what is permanently deleted.
- **Backend + RLS Alignment:** Because the FastAPI backend uses `service_role`, every endpoint must enforce `require_patient_access` or `require_patient_owner` matching the matrix above, while RLS policies mirror the exact same rules for defense-in-depth.

---

## 7. Preserved V2 Scope & Migration Sequence

All other V2 specifications remain unchanged:
- **Multi-asset memories:** `memories` (1) → `memory_media` (N).
- **Decoupled approvals:** Suggestion approval never auto-publishes a memory; explicit memory approval is required.
- **Private storage:** `memory-originals` (50 MB max) and `memory-thumbnails` (`image/webp` only, 2 MB max, `thumb.webp` path).
- **Migration sequence:**
  1. `002_memories_media_and_approvals.sql` (Phase 2 core tables, composite FKs, triggers, RLS, and Phase 2 private buckets).
  2. `003_sessions_videos_and_insights.sql` (Phases 4–6 future tables and voice/video buckets).

---

## 8. Remaining Risks & Unresolved Decisions

1. **Delegated Caregiver Publishing Preference:** V3 restricts memory publishing (`approve_memory` / `reject_memory`) to `owner` only. If the team wants trusted `family` caregivers to also publish memories directly to the patient view, confirm before implementation so the dependency/policy can be adjusted.
2. **Thumbnail Upload Failure Policy:** Confirm whether a failed thumbnail verification on an image upload should fail the entire media confirmation or allow the original image to succeed without a thumbnail (with a retryable thumbnail state).
3. **Magic-Byte Library Choice:** For server-side file signature inspection in FastAPI, the team will need to choose between lightweight built-in header-byte checks (zero new OS dependencies) or `python-magic` (requires `libmagic` on Windows/Render). Pure Python header-byte validation for the small fixed allowlist avoids Render/Windows binary dependency issues.
