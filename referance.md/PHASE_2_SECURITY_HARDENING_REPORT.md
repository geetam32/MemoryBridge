# MemoryBridge — Phase 2 Security Hardening Report

**Document Date:** 26 November 2026  
**Scope:** Implementation of H-1, H-2, M-1, L-1, L-2, and expanded security test coverage  
**Migration Status:** `supabase/migrations/002_memories_media_and_approvals.sql` remains **local and unapplied** (no live Supabase connection was made).

---

## 1. H-1 Implementation: FFprobe Demuxer & External-Reference Hardening

**File:** [backend/app/media/validation.py](file:///f:/Projects/MemoryBridge-main/backend/app/media/validation.py)

- Derived the FFprobe `-f <demuxer>` argument strictly from the Python magic-byte `detected_mime` (`_DEMUXER_BY_MIME`), never from user input or filename extensions:
  - ISO BMFF (`video/mp4`, `audio/mp4`, `video/quicktime`): `-f mov,mp4,m4a,3gp,3g2,mj2` + `-enable_drefs 0` (disables external data reference atoms).
  - WebM (`video/webm`, `audio/webm`): `-f matroska,webm`.
  - MP3 (`audio/mpeg`): `-f mp3`.
  - WAV (`audio/wav`): `-f wav`.
  - OGG (`audio/ogg`): `-f ogg`.
- Unsupported or unmapped MIME types are rejected with `422 UPLOAD_VERIFICATION_FAILED` before FFprobe is invoked.
- Preserved `shell=False`, `timeout=12`, `-protocol_whitelist file`, isolated `tempfile.mkdtemp(prefix="mb_verify_")` (`0600` file permissions), and unconditional `finally: shutil.rmtree(...)` cleanup.
- **Honest Limitation:** These flags eliminate playlist auto-probing and MOV external-reference vectors, but they do **not** constitute an OS-level filesystem sandbox. Production deployment on Render/Linux should run under an unprivileged non-root container user.

---

## 2. H-2 Concurrency Design: Atomic Upload Confirmation

**Files:** [backend/app/repositories/memory_repository.py](file:///f:/Projects/MemoryBridge-main/backend/app/repositories/memory_repository.py), [backend/app/services/memory_service.py](file:///f:/Projects/MemoryBridge-main/backend/app/services/memory_service.py), [backend/app/schemas/memory.py](file:///f:/Projects/MemoryBridge-main/backend/app/schemas/memory.py)

- Replaced the non-atomic Python status check with an atomic state machine: `pending → verifying → uploaded` (or `verifying → failed` on download/validation error).
- `MemoryRepository.claim_media_for_verification()` executes a conditional `UPDATE` scoped by `(id, memory_id, patient_id, upload_status='pending')`, setting `upload_status='verifying'` and `verifying_started_at=now()`.
- If `claim_media_for_verification()` returns `None`, `MemoryService.confirm_media_upload()` checks whether the row exists (`404 MEDIA_NOT_FOUND`) or is already in `'verifying'`, `'uploaded'`, or `'failed'` (`409 INVALID_UPLOAD_STATE`).
- Only the single winning caller downloads, validates, or cleans up Storage objects; concurrent callers return `409` immediately without touching Storage.
- Final persistence uses `update_media_fields_if_status(..., expected_upload_status="verifying")`. If the DB update fails, `500 UPLOAD_CONFIRMATION_FAILED` is raised rather than falsely returning success.
- Original and thumbnail lifecycles remain independent (`thumbnail_status` failure never invalidates a verified original).

---

## 3. Local Migration 002 Changes Required for H-2

**File:** [supabase/migrations/002_memories_media_and_approvals.sql](file:///f:/Projects/MemoryBridge-main/supabase/migrations/002_memories_media_and_approvals.sql)

1. Updated `memory_media.upload_status` `CHECK` constraint to allow `'verifying'`:
   `check (upload_status in ('pending', 'verifying', 'uploaded', 'failed'))`
2. Added `verifying_started_at timestamptz` column on `public.memory_media` to serve as a lease timestamp for recovering crashed/abandoned `'verifying'` rows.
3. Updated `idx_memory_media_pending_cleanup` partial index predicate to `where upload_status in ('pending', 'verifying')`.

*(Note: This local migration is NOT compatible with any database where an earlier draft of `002` without `'verifying'` was already applied. Migration 002 remains unapplied.)*

---

## 4. M-1 Outcome: Oversized Storage Download Protection

- Inspected `storage3._sync.file_api.SyncBucketActionsMixin`: `download(path)` returns `bytes` directly and does **not** support chunked streaming, whereas `info(path)` returns object metadata (`size`).
- Added `MemoryRepository.get_object_size(bucket, path)` using `storage.from_(bucket).info(path)` **before** calling `download_object()` in `confirm_media_upload`.
- If `get_object_size` reports `size <= 0` or `size > MAX_ORIGINAL_BYTES` (or `> MAX_THUMBNAIL_BYTES` for thumbnails), the backend deletes the oversized object, marks `upload_status='failed'`, and raises `422 UPLOAD_VERIFICATION_FAILED` without downloading it.
- **Limitation:** If `info()` metadata is unavailable or returns `None`, `storage3.download()` still buffers the response in memory before `verify_media_bytes` checks `len(data)`. A future streaming improvement can use a short-lived signed read URL + `httpx.stream("GET", ...)` with a hard byte counter at `MAX_ORIGINAL_BYTES + 1`.

---

## 5. L-1 & L-2 Outcomes

- **L-1 (Storage Cleanup Logging):** `_safe_delete_storage` in `MemoryService` now logs a sanitized `logging.warning` containing only `bucket`, `media_id`, `patient_id`, and exception class name—never logging keys, signed URLs, tokens, or personal content, and never masking the original `AppError`.
- **L-2 (Signed Upload URL Expiry):** Inspected `storage3.types.CreateSignedUploadUrlOptions`, which only accepts `{'upsert': 'str'}` (no custom `expires_in` parameter is supported by the SDK). Updated `create_signed_upload_url` to pass `options={"upsert": "false"}` explicitly, and documented that Supabase `storage-api` applies its default upload-token TTL (~2 hours).

---

## 6. Tests Added & Exact Results

Command executed:
```powershell
& "backend\.venv\Scripts\python.exe" -m pytest -v
```

**Result:** **23 passed, 1 skipped, 0 failed** (0 regressions):
- `test_health.py`: **1 passed**
- `test_auth_and_patients.py`: **7 passed**
- `test_media_validation.py`: **7 passed** (added explicit `-f` demuxer checks across all 7 AV container types, `-enable_drefs 0` checks for MOV/MP4/M4A, non-zero FFprobe exit code, malformed JSON, zero-duration, timeout, and temp-dir cleanup).
- `test_memory_foundation.py`: **8 passed** (added revoked access & missing user ID tests, `ThreadPoolExecutor` + `Barrier` concurrent confirmation race test, double-confirm `409` test, missing/oversized Storage pre-download rejection test, failed-delete `caplog` warning test, and final DB update failure `500` test).
- `test_rls_direct.py`: **1 skipped** *(live Supabase RLS env vars not configured)*.

*(Note: Mocked/in-memory tests verify Python logic and concurrency semantics deterministically, not live PostgreSQL RLS or live Supabase Storage behavior.)*

---

## 7. Remaining Security Limitations & Readiness for API Implementation

1. **Live Supabase Verification Pending:** Migration `002` must be applied and tested against live PostgreSQL 17.12 and Supabase Storage (`create_signed_upload_url`, `info`, `download`, `remove`).
2. **Container Isolation in Production:** On Render, run FastAPI/workers as a non-root user so FFprobe operates with minimal OS privileges.
3. **Stale `pending`/`verifying` Lease Sweep:** Implement a periodic cleanup task for rows stuck in `'pending'` (>1 hour) or `'verifying'` (>5 minutes).

**Verdict:** **Yes — the backend foundation is now ready for Phase 2 API endpoint implementation (`backend/app/api/v1/memories.py`).**
