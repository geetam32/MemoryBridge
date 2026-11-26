# MemoryBridge — Phase 2: Final Database & Storage Architecture Design (FINAL)

**Document Date:** 26 November 2026  
**Author:** Senior Software Architect  
**Project:** MemoryBridge (Temporary Working Name)  
**Status:** Final Approved Design (**Design-Only — No SQL generated, no migrations, no code or database changes made**)

---

## 1. Summary of Final Clarifications (V4 → FINAL)

Preserving all approved V4 architecture decisions, this **FINAL** specification incorporates four precision clarifications:

| # | Clarification Area | Final Specification |
|---|---|---|
| **1** | **Conditional `thumbnail_status` constraints & explicit insert** | Added strict conditional `CHECK` rules tying `thumbnail_status` to `media_type` and `thumbnail_bucket`/`thumbnail_path` presence. Backend insert logic explicitly sets `'not_applicable'` for `audio` and `'pending'` for `image`/`video`. |
| **2** | **FFprobe & Pillow media-verification security** | Enforces subprocess timeout (≤ 10–15s), `shell=False`, no network access (`-protocol_whitelist file`), isolated temp storage, Pillow `MAX_IMAGE_PIXELS` decompression-bomb limits, guaranteed `finally` cleanup, and safe error envelopes. |
| **3** | **Collection permissions (`owner` vs. `family`)** | Both `owner` and `family` can create/edit collections and manage `collection_items`; **only `owner`** can delete an entire `memory_collections` record. |
| **4** | **Signed upload URL security** | Server-generated UUID `media_id` guarantees unique paths with no overwrite (`upsert = false`), short-lived URLs, exact DB-stored path verification at `/confirm`, and zero frontend control over bucket or path selection. |

---

## 2. Final V1 Caregiver Permission Matrix

Reuses Phase 1 `caregiver_patient_access` (`role IN ('owner', 'family')`, `status = 'active'`).

| Capability | `owner` | `family` (Delegated) | Backend Dependency | PostgreSQL RLS Policy |
|---|---|---|---|---|
| View patient profile, memories, media, collections & audit logs | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| Create draft memories & upload media (`upload-intent` / `confirm`) | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| Retry failed thumbnails | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| Edit draft memory metadata | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| **Create & edit collections; add/remove/reorder `collection_items`** | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| Approve / edit / reject AI suggestions (individual & bulk) | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| **Publish / approve / reject / unpublish memory for patient view** | ✅ Yes | ❌ No | `require_patient_owner` | `is_patient_owner(patient_id)` |
| **Delete entire `memory_collections` record** | ✅ Yes | ❌ No | `require_patient_owner` | `is_patient_owner(patient_id)` |
| **Delete memories or media assets** | ✅ Yes | ❌ No | `require_patient_owner` | `is_patient_owner(patient_id)` |
| **Manage caregiver access (invite, change role, revoke)** | ✅ Yes | ❌ No | `require_patient_owner` | `is_patient_owner(patient_id)` *(existing)* |

---

## 3. Conditional `thumbnail_status` Specification (`memory_media`)

### 3.1 Conditional Database `CHECK` Rules
`memory_media` enforces three coupled invariants at the database level:
1. **Allowed Status Values:**
   - `upload_status`: `'pending'` | `'uploaded'` | `'failed'`
   - `thumbnail_status`: `'not_applicable'` | `'pending'` | `'ready'` | `'failed'`
2. **Media-Type Coupling:**
   - When `media_type = 'audio'`: `thumbnail_status` **must** equal `'not_applicable'`.
   - When `media_type IN ('image', 'video')`: `thumbnail_status` **must** be in `('pending', 'ready', 'failed')` (never `'not_applicable'`).
3. **Bucket & Path Coupling:**
   - When `thumbnail_status = 'ready'`: `thumbnail_bucket` **must** equal `'memory-thumbnails'` AND `thumbnail_path` **must** be `NOT NULL`.
   - When `thumbnail_status IN ('not_applicable', 'pending', 'failed')`: `thumbnail_bucket` **must** be `NULL` AND `thumbnail_path` **must** be `NULL`.

### 3.2 Explicit Backend Insert Logic
- During `POST /api/v1/memories/upload-intent`, the backend **explicitly** assigns `thumbnail_status` based on the validated `media_type`:
  - `media_type == "audio"` → `thumbnail_status = "not_applicable"`
  - `media_type in ("image", "video")` → `thumbnail_status = "pending"`
- The backend never relies on an implicit SQL column default for `thumbnail_status`.

---

## 4. Signed Upload URL & Path Security

```mermaid
sequenceDiagram
    autonumber
    actor Caregiver
    participant FE as Frontend
    participant API as FastAPI Backend
    participant DB as PostgreSQL (memory_media)
    participant ST as Supabase Storage (Private)

    Caregiver->>FE: Select file(s)
    FE->>API: POST /api/v1/memories/upload-intent<br/>(patient_id, memory_id, media_type, hints)
    Note over API: Frontend CANNOT specify bucket or path
    API->>API: 1. require_patient_access(patient_id)<br/>2. Generate fresh UUID media_id<br/>3. Derive unique paths (no overwrite)
    API->>DB: Insert memory_media (upload_status='pending',<br/>thumbnail_status='pending'|'not_applicable', exact storage_path)
    API->>ST: Create short-lived signed upload URLs (upsert=false)
    API-->>FE: 201 { media_id, upload_url, thumb_upload_url }

    FE->>ST: PUT binary to signed upload_url(s)
    FE->>API: POST /api/v1/memories/{memory_id}/media/{media_id}/confirm
    Note over API,DB: Backend reads exact storage_path from DB row<br/>(ignores any client-supplied path)
    API->>ST: Verify object at DB storage_path + 3-layer validation
```

### Signed URL Security Controls
1. **Unique, Non-Colliding Paths:** Each `upload-intent` generates a fresh server-side `media_id` (UUID) and constructs:
   - Original: `patient/{patient_id}/memories/{memory_id}/{media_id}/original.{ext}` in `memory-originals`
   - Thumbnail (if image/video): `patient/{patient_id}/memories/{memory_id}/{media_id}/thumb.webp` in `memory-thumbnails`
2. **No Overwriting Existing Objects:** Signed upload URLs are created with `upsert = false` for newly generated `media_id` paths only. Existing objects cannot be overwritten.
3. **Short-Lived Expiry:** Signed upload URLs expire in 5–10 minutes; signed read URLs expire in 15 minutes.
4. **Zero Client Path Control:** The frontend cannot pass `storage_bucket`, `storage_path`, or `thumbnail_path` in either `/upload-intent` or `/confirm`.
5. **Exact Path Verification at Confirmation:** `/confirm` looks up `memory_media` by `(id = media_id, memory_id, patient_id)` and inspects **only** the `storage_path` recorded in that database row.

---

## 5. Three-Layer Media Verification & FFprobe / Pillow Hardening

Frontend-provided MIME types and sizes are treated strictly as untrusted hints. Every object undergoes zero-trust server-side verification before `upload_status` transitions to `'uploaded'`:

1. **Ownership & Size Gate:** Verify `memory_media` belongs to `(memory_id, patient_id)` in `'pending'` state, confirm object existence in Storage, and verify **actual stored byte size** (`≤ 50 MB` for originals, `≤ 2 MB` for thumbnails).
2. **Layer 1 — Pure Python Signature / Header-Byte Check (No `libmagic`):** Validate leading magic bytes against the fixed allowlist (JPEG, PNG, WebP, MP4/M4A, QuickTime, WebM, MP3, WAV, OGG) and confirm match with declared `media_type`.
3. **Layer 2 — Hardened Pillow Image Verification:**
   - Enforce `Image.MAX_IMAGE_PIXELS` (e.g., `25_000_000` pixels) and maximum dimension bounds (e.g., `10,000 × 10,000`) **before** decoding to block decompression bombs.
   - Run `Image.verify()` and decode check; extract authoritative `width` and `height`.
   - Thumbnails must strictly verify as `WEBP`.
4. **Layer 3 — Hardened FFprobe Audio/Video Verification:**
   - Stream the object to an isolated temporary file inside an OS-managed temp directory (`0600` permissions).
   - Execute `ffprobe` with:
     - **Subprocess timeout:** `timeout=10` seconds (max 15s), `shell=False`.
     - **No network access:** Restrict protocols via `-protocol_whitelist file` and pass only the local temp file path (blocking SSRF via crafted container/playlist references).
     - **Stream & duration checks:** Require valid audio/video stream matching `media_type` and `duration > 0`; extract `duration_seconds`, `width`, `height`, and codec metadata.
5. **Guaranteed Temp-File Cleanup & Safe Error Handling:**
   - Wrap verification in `try ... finally` to unconditionally delete temporary files on success, failure, or timeout.
   - Catch `TimeoutExpired`, `DecompressionBombError`, `UnidentifiedImageError`, and `OSError`; log sanitized diagnostics server-side only; delete invalid Storage objects; mark `upload_status = 'failed'`; return `422 UPLOAD_VERIFICATION_FAILED`.

*(Independent thumbnail failure handling from V4 remains unchanged: if the original passes and the thumbnail fails, `upload_status = 'uploaded'` and `thumbnail_status = 'failed'`, with retry endpoint and frontend fallbacks.)*

---

## 6. Preserved Architecture & Migration Sequence

- **Phase 1 (Unchanged):** `caregiver_profiles`, `patients`, `caregiver_patient_access`, `has_patient_access()`, `is_patient_owner()`, `set_updated_at()`.
- **Migration `002_memories_media_and_approvals.sql` (Phase 2):** `memories`, `memory_media`, `memory_ai_suggestions`, `approval_audit_logs`, `memory_collections`, `collection_items`, plus private buckets `memory-originals` and `memory-thumbnails`.
- **Migration `003_sessions_videos_and_insights.sql` (Phases 4–6):** `reminiscence_sessions`, `session_activities`, `caregiver_observations`, `video_jobs`, `recommendations`, plus future voice/video buckets.

---

## 7. Confirmation

**This is a design-only specification. No SQL was generated, no migration files were created or modified, no application code was changed, and no database operations were executed.**
