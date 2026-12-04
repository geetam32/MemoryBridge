# MemoryBridge — Phase 2: Final Database & Storage Architecture Design (V4)

**Document Date:** 26 November 2026  
**Author:** Senior Software Architect  
**Project:** MemoryBridge (Temporary Working Name)  
**Status:** Final Approved Design V4 (**Design-Only — No SQL generated, no code or database changes made**)

---

## 1. Summary of Final Decisions in V4

This V4 specification preserves all approved V3 architecture decisions (Phase 1 foundation, multi-asset `memories` + `memory_media`, composite FKs, decoupled suggestion/memory approval, append-only `approval_audit_logs` with `actor_type`/`actor_label`) and incorporates three final decisions:

| # | Decision Area | V4 Final Specification |
|---|---|---|
| **1** | **Final V1 Caregiver Permission Matrix** | Locks `owner`-only authority for publishing, approving/rejecting memories for patient visibility, unpublishing, and deletion. Both `owner` and delegated `family` caregivers may view, upload media, edit drafts, manage collections, and approve/reject AI suggestions. |
| **2** | **Independent Thumbnail Lifecycle** | Decouples `thumbnail_status` (`not_applicable` \| `pending` \| `ready` \| `failed`) from `upload_status` (`pending` \| `uploaded` \| `failed`). A failed thumbnail never invalidates a verified original, supports retry, and defines clear frontend fallbacks. |
| **3** | **3-Layer Media Verification** | Zero-trust server-side pipeline using: (1) pure Python header-byte/signature validation (no `libmagic`), (2) **Pillow** structural verification for images, and (3) **FFprobe** container/stream verification for audio and video, plus actual stored size and ownership checks. |

---

## 2. Final V1 Caregiver Permission Matrix

Reuses Phase 1 `caregiver_patient_access` (`role IN ('owner', 'family')`, `status = 'active'`) without introducing additional role tables.

```mermaid
flowchart TD
    Req["Authenticated Caregiver Request"] --> Access{"Active row in<br/>caregiver_patient_access?"}
    Access -->|No| E404["404 PATIENT_NOT_FOUND"]
    Access -->|Yes| Action{"Requested Action"}

    Action -->|"View memories, media, collections, audit logs"| Both["Allowed: owner & family<br/>Backend: require_patient_access<br/>RLS: has_patient_access()"]
    Action -->|"Upload media, edit drafts, manage collections"| Both
    Action -->|"Approve / edit / reject AI suggestions (individual or bulk)"| Both
    Action -->|"Retry failed thumbnail"| Both

    Action -->|"Publish / approve / reject / unpublish memory"| OwnerOnly{"role == 'owner'?"}
    Action -->|"Delete memory, media, or collection"| OwnerOnly
    Action -->|"Manage caregiver access (invite / revoke)"| OwnerOnly

    OwnerOnly -->|Yes| AllowOwner["Allowed: owner only<br/>Backend: require_patient_owner<br/>RLS: is_patient_owner()"]
    OwnerOnly -->|No| E403["403 FORBIDDEN_PATIENT"]
```

### Final V1 Role-Based Access Table

| Capability | `owner` | `family` (Delegated) | Backend Dependency | PostgreSQL RLS Policy |
|---|---|---|---|---|
| View patient profile, memories, media & collections | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| View AI suggestions & approval audit logs | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| Create draft memories & upload media (`upload-intent` / `confirm`) | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| Retry thumbnail generation / upload | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| Edit draft memory metadata & manage collection items | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| Approve / edit / reject AI suggestions (individual & bulk) | ✅ Yes | ✅ Yes | `require_patient_access` | `has_patient_access(patient_id)` |
| **Publish / approve memory for patient visibility** | ✅ Yes | ❌ No | `require_patient_owner` | `is_patient_owner(patient_id)` |
| **Reject / unpublish memory from patient visibility** | ✅ Yes | ❌ No | `require_patient_owner` | `is_patient_owner(patient_id)` |
| **Delete memories, media assets, or collections** | ✅ Yes | ❌ No | `require_patient_owner` | `is_patient_owner(patient_id)` |
| **Manage caregiver access (invite, change role, revoke)** | ✅ Yes | ❌ No | `require_patient_owner` | `is_patient_owner(patient_id)` *(existing)* |

---

## 3. Updated `memory_media` Schema Additions (Thumbnail Independence)

Preserves all V3 columns, composite FK `(memory_id, patient_id) -> memories(id, patient_id)`, and unique constraint `(id, memory_id, patient_id)`, with `thumbnail_status` added to separate thumbnail tracking from original upload status:

| Column | Type | Nullable | Default | Allowed Values / Rules |
|---|---|---|---|---|
| `upload_status` | Text | No | `'pending'` | `'pending'` \| `'uploaded'` \| `'failed'` *(tracks original file only)* |
| `thumbnail_status` | Text | No | `'pending'` (image/video) or `'not_applicable'` (audio) | `'not_applicable'` \| `'pending'` \| `'ready'` \| `'failed'` |
| `thumbnail_bucket` | Text | Yes | `NULL` | `'memory-thumbnails'` when `thumbnail_status = 'ready'` |
| `thumbnail_path` | Text | Yes | `NULL` | `patient/{patient_id}/memories/{memory_id}/{media_id}/thumb.webp` when `ready` |

---

## 4. Updated Upload & Independent Thumbnail Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Caregiver
    participant FE as Frontend
    participant API as FastAPI Backend
    participant DB as PostgreSQL (memory_media)
    participant ST as Supabase Storage (Private)

    Caregiver->>FE: Select media & initiate upload
    FE->>API: POST /api/v1/memories/upload-intent
    API->>API: Validate caregiver access + untrusted hints
    API->>DB: Insert memory_media (upload_status='pending', thumbnail_status='pending'|'not_applicable')
    API->>ST: Issue signed upload URLs (original + optional thumb)
    API-->>FE: 201 { media_id, upload_url, thumb_upload_url }

    FE->>ST: PUT original binary to upload_url
    opt Image/Video Thumbnail
        FE->>ST: PUT thumb.webp to thumb_upload_url
    end

    FE->>API: POST /api/v1/memories/{memory_id}/media/{media_id}/confirm

    Note over API,ST: Step A: Original Verification (Authoritative)
    API->>ST: Check existence, actual size (<=50MB), header bytes, Pillow / FFprobe
    alt Original fails verification
        API->>ST: Delete original & any thumbnail objects
        API->>DB: Set upload_status='failed', thumbnail_status='failed'
        API-->>FE: 422 UPLOAD_VERIFICATION_FAILED
    else Original passes verification
        API->>DB: Set upload_status='uploaded', verified mime_type, file_size_bytes, metadata

        Note over API,ST: Step B: Independent Thumbnail Verification
        alt Thumbnail not applicable (audio)
            API->>DB: Keep thumbnail_status='not_applicable'
        else Thumbnail exists, <=2MB, WebP header + Pillow valid
            API->>DB: Set thumbnail_status='ready', thumbnail_bucket, thumbnail_path
        else Thumbnail missing or invalid
            API->>ST: Delete invalid thumbnail object (if present)
            API->>DB: Set thumbnail_status='failed', thumbnail_path=NULL
        end
        API-->>FE: 200 MemoryMediaRead (original usable even if thumbnail_status='failed')
    end
```

### Thumbnail Retry & Frontend Fallback Behavior
1. **Retry Mechanism:**
   - Caregivers or the frontend can trigger `POST /api/v1/memories/{memory_id}/media/{media_id}/thumbnail/retry` when `upload_status = 'uploaded'` and `thumbnail_status = 'failed'`.
   - The backend can either issue a fresh signed upload URL for `thumb.webp` or generate a `400px` WebP thumbnail server-side from the verified original in `memory-originals` (using Pillow for images or FFmpeg frame extraction for videos) and update `thumbnail_status = 'ready'`.
2. **Frontend Fallback Rules (when `thumbnail_status !== 'ready'`):**
   - **Image (`media_type = 'image'`):** Render the signed URL of the verified original image with `loading="lazy"` and `object-fit: cover`.
   - **Video (`media_type = 'video'`):** Render a calm, accessible video placeholder card with a film icon and the memory title.
   - **Audio (`media_type = 'audio'`):** Render an accessible audio story card with a speaker/waveform icon.

---

## 5. Three-Layer Media Validation Architecture

Frontend-provided MIME types and file sizes are **never trusted**. Every uploaded object is verified server-side before `upload_status` becomes `'uploaded'`.

```mermaid
flowchart LR
    Obj["Stored Object in<br/>Supabase Storage"] --> Own["0. Ownership & State Check<br/>(patient_id, memory_id, pending)"]
    Own --> Size["1. Actual Size Check<br/>(Originals <= 50MB, Thumbs <= 2MB)"]
    Size --> Sig["2. Python Header-Byte Check<br/>(No libmagic; strict magic bytes)"]
    Sig -->|Image| Pil["3a. Pillow Verification<br/>(Image.verify() + dimensions)"]
    Sig -->|Audio / Video| FFP["3b. FFprobe Verification<br/>(Container, stream, duration)"]

    Pil -->|Pass| OK["upload_status = 'uploaded'<br/>Store verified MIME, size & metadata"]
    FFP -->|Pass| OK

    Size -->|Fail| Fail["Delete Storage Object<br/>upload_status = 'failed'"]
    Sig -->|Fail| Fail
    Pil -->|Fail| Fail
    FFP -->|Fail| Fail
```

### Layer-by-Layer Specification
1. **Ownership & State Gate:**
   - Verify active caregiver access (`require_patient_access(patient_id)`).
   - Verify `memory_media` row belongs to `(memory_id, patient_id)` and `upload_status = 'pending'`.
2. **Actual Stored Size Check:**
   - Query Supabase Storage object metadata via `service_role`. Reject if missing, `0` bytes, or above bucket limit (`50 MB` for `memory-originals`, `2 MB` for `memory-thumbnails`).
3. **Layer 1 — Pure Python Header-Byte / Signature Validation (No `libmagic`):**
   - Read leading header bytes from the stored object and match exact signatures for the allowed formats:
     - Images: JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`), WebP (`RIFF....WEBP`).
     - Video: MP4 / QuickTime (`ftyp` box), WebM (`1A 45 DF A3` EBML).
     - Audio: MP3 (`ID3` or frame sync), WAV (`RIFF....WAVE`), OGG (`OggS`), M4A (`ftyp`).
   - Confirm the detected signature matches the declared `media_type` (`image`, `video`, or `audio`).
4. **Layer 2 — Pillow Image Verification:**
   - Open image bytes with **Pillow**, run `Image.verify()` (and decode check), confirm format (`JPEG`, `PNG`, or `WEBP`), and record `width` and `height` in `memory_media.metadata`.
   - For `memory-thumbnails`, strictly require `WEBP` format.
5. **Layer 3 — FFprobe Audio/Video Verification:**
   - Run **FFprobe** (`-v error -show_format -show_streams -of json`) on audio and video uploads.
   - Verify at least one valid audio stream (for `audio`) or video stream (for `video`), positive duration (`duration > 0`), and extract `duration_seconds`, `width`, `height`, and codec metadata into `memory_media.metadata`.
6. **Failure Cleanup:**
   - Any object failing ownership, size, header-byte, Pillow, or FFprobe validation is immediately deleted from Supabase Storage, `upload_status` is updated to `'failed'`, and a safe error envelope is returned.

---

## 6. Preserved V3 Architecture & Migration Sequence

All other V3 specifications remain unchanged:
- **Tables (Migration `002_memories_media_and_approvals.sql`):** `memories`, `memory_media` (with `thumbnail_status`), `memory_ai_suggestions`, `approval_audit_logs` (composite FKs, `actor_type`/`actor_label`, append-only trigger), `memory_collections`, `collection_items`, plus private buckets `memory-originals` and `memory-thumbnails`.
- **Future Phases (Migration `003_sessions_videos_and_insights.sql`):** `reminiscence_sessions`, `session_activities`, `caregiver_observations`, `video_jobs`, `recommendations`.

---

## 7. Final Unresolved Risks & Operational Notes

1. **FFprobe Availability in Deployment:** Backend confirmation for audio/video requires `ffprobe` (part of FFmpeg) to be installed on both the local development machine and the Render web service container.
2. **Temporary Memory/Disk Footprint for Verification:** Running Pillow/FFprobe on up to 50 MB files requires streaming to a bounded temporary file (`tempfile`) and explicitly deleting it in a `finally` block so Render instance disk/RAM is not exhausted.
3. **Abandoned Upload Cleanup Scheduling:** A periodic sweep (or pg_cron / Render cron) is still needed to clean up stale `pending` rows older than 1 hour.

---

## 8. Confirmation

**No SQL migrations were generated or modified, no backend or frontend code was changed, and no database or UI operations were executed.**
