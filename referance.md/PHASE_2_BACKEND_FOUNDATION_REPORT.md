# MemoryBridge — Phase 2 Backend Foundation Implementation Report

**Document Date:** 26 November 2026  
**Project Path:** `F:\Projects\MemoryBridge-main`  
**Design Reference:** [PHASE_2_FINAL_DATABASE_DESIGN_FINAL.md](file:///f:/Projects/MemoryBridge-main/PHASE_2_FINAL_DATABASE_DESIGN_FINAL.md)  
**Migration Status:** `002_memories_media_and_approvals.sql` remains **local and unapplied** (no live Supabase connection was made).

---

## 1. Files Created and Modified

| File Path | Action | Purpose |
|---|---|---|
| [backend/requirements.txt](file:///f:/Projects/MemoryBridge-main/backend/requirements.txt) | Modified | Added `Pillow>=11.0.0` (installed `Pillow-13.0.0` in `backend/.venv`). |
| [backend/app/media/validation.py](file:///f:/Projects/MemoryBridge-main/backend/app/media/validation.py) | Created | 3-layer zero-trust media validation engine (magic bytes, Pillow, hardened FFprobe). |
| [backend/app/schemas/memory.py](file:///f:/Projects/MemoryBridge-main/backend/app/schemas/memory.py) | Created | Pydantic v2 request/response schemas for memories, media, upload-intent/confirm, suggestions, and collections. |
| [backend/app/repositories/memory_repository.py](file:///f:/Projects/MemoryBridge-main/backend/app/repositories/memory_repository.py) | Created | Patient-scoped Supabase repository for Phase 2 tables and Storage signed URL / IO helpers. |
| [backend/app/services/memory_service.py](file:///f:/Projects/MemoryBridge-main/backend/app/services/memory_service.py) | Created | Business logic, explicit service-layer access/owner checks, draft editing, upload confirmation, and collections. |
| [backend/tests/test_media_validation.py](file:///f:/Projects/MemoryBridge-main/backend/tests/test_media_validation.py) | Created | 7 unit tests covering signatures, size limits, Pillow, FFprobe timeouts/errors, and temp-dir cleanup. |
| [backend/tests/test_memory_foundation.py](file:///f:/Projects/MemoryBridge-main/backend/tests/test_memory_foundation.py) | Created | 5 unit tests covering cross-patient isolation, owner/family boundaries, upload/thumbnail lifecycle, and draft guards. |

*(Phase 1 migration, Phase 1 auth/patient code, and frontend files were not modified.)*

---

## 2. Architecture & Implementation Decisions

1. **Zero-Trust Media Verification (`backend/app/media/validation.py`):**
   - Never trusts browser-supplied MIME types or sizes.
   - `upload-intent` treats client hints strictly as untrusted pre-flight hints to derive a fresh UUID-scoped `storage_path` (`patient/{patient_id}/memories/{memory_id}/{media_id}/original.{ext}`).
   - `confirm_media_upload` reads the exact `storage_path` from the `memory_media` DB row, downloads the object, verifies actual size, signature, and container/image structure, and deletes invalid objects on failure.
2. **Independent Thumbnail Lifecycle (`MemoryService.confirm_media_upload`):**
   - `thumbnail_status` is explicitly set to `'not_applicable'` for `audio` and `'pending'` for `image`/`video` at insert time.
   - During confirmation, if the original passes verification and the thumbnail is missing or fails WebP/Pillow verification, the original remains `'uploaded'` while `thumbnail_status` is set to `'failed'` (never invalidating a valid original).
3. **Service-Layer Authorization Defense-in-Depth (`MemoryService`):**
   - Because `get_supabase_admin()` uses `SUPABASE_SERVICE_ROLE_KEY` (which bypasses RLS), `MemoryService` explicitly verifies `patient_repo.get_active_access(user_id, patient_id)` on every operation (`_require_patient_access` and `_require_patient_owner`).
   - Draft editing (`update_draft_memory`, `update_media_metadata`) enforces `approval_status == 'pending_review'` (`409 MEMORY_NOT_EDITABLE` otherwise).
4. **Safe Schema Exposure (`backend/app/schemas/memory.py`):**
   - `MemoryMediaRead` exposes `signed_url` / `thumbnail_url` fields rather than internal `storage_bucket` or raw `storage_path` strings.

---

## 3. Validation Methods Implemented (`validation.py`)

- **Size Bounds:** `0 < size <= 52,428,800` (50 MB) for originals; `0 < size <= 2,097,152` (2 MB) for thumbnails.
- **Layer 1 — Python Signature / Magic-Byte Detection (`detect_signature`):**
  - JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`), WebP (`RIFF....WEBP`), WAV (`RIFF....WAVE`), OGG (`OggS`), MP3 (`ID3` or MPEG frame sync), WebM (`1A 45 DF A3`), MP4/QuickTime/M4A (`ftyp` + brand check), matched against declared `media_type`.
- **Layer 2 — Hardened Pillow Image Verification (`validate_image_file`):**
  - Enforces `Image.MAX_IMAGE_PIXELS = 25_000_000` and `MAX_IMAGE_DIMENSION = 10_000` before/during decode.
  - Runs `img.verify()` and `img.load()`; strictly requires `WEBP` for thumbnails.
- **Layer 3 — Hardened FFprobe A/V Verification (`validate_av_file_with_ffprobe`):**
  - Writes bytes to an isolated `tempfile.mkdtemp(prefix="mb_verify_")` directory (`0600` file permissions).
  - Invokes `ffprobe` with `shell=False`, `timeout=12`, `-protocol_whitelist file`, and `cwd=temp_dir`.
  - Requires at least one matching `video` or `audio` stream and `duration > 0`.
  - Always removes the isolated temp directory in a `finally` block.

---

## 4. Tests Executed and Exact Results

Command executed:
```powershell
& "backend\.venv\Scripts\python.exe" -m pytest -v
```

Results: **20 passed, 1 skipped, 0 failed** (zero regressions in existing Phase 1 tests):
- `test_health.py`: **1 passed**
- `test_auth_and_patients.py`: **7 passed**
- `test_media_validation.py`: **7 passed**
- `test_memory_foundation.py`: **5 passed**
- `test_rls_direct.py`: **1 skipped** *(expected: live Supabase RLS test env vars not configured)*

*(Note: Mocked in-memory repositories in `test_memory_foundation.py` verify service-layer logic and permissions; they do not prove live PostgreSQL RLS behavior.)*

---

## 5. Dependencies Added

- `Pillow>=11.0.0` added to `backend/requirements.txt` (`Pillow-13.0.0` installed in `backend/.venv`).

---

## 6. Remaining Limitations & What Requires Live Supabase Access

1. **API Router Not Yet Mounted:** Per scope boundaries ("Do not implement the entire Memory Library API in this task"), `backend/app/api/v1/memories.py` remains a placeholder until the API endpoint task.
2. **Approval Transitions, Deletion & Thumbnail Retry Endpoints:** Explicit memory publish/reject (`approval_audit_logs` atomic writes), backend-controlled Storage + DB deletion, and `/thumbnail/retry` will be added in the API/endpoint step.
3. **Requires Live Supabase Access:**
   - Applying `supabase/migrations/002_memories_media_and_approvals.sql` to create the 6 tables, triggers, RLS policies, and `memory-originals` / `memory-thumbnails` buckets.
   - End-to-end integration testing of `MemoryRepository` against PostgREST and `create_signed_upload_url` / `download` / `remove` against live Supabase Storage.
   - Verifying PostgreSQL RLS policies directly (`test_rls_direct.py` and Phase 2 RLS tests).

---

## 7. Recommended Next Implementation Step

1. **Apply Migration `002_memories_media_and_approvals.sql`** in the Supabase Dashboard SQL Editor and run the `storage.buckets` verification query.
2. **Implement Phase 2 API Endpoints (`backend/app/api/v1/memories.py`)**, including atomic memory/suggestion approval with `approval_audit_logs`, `/thumbnail/retry`, and backend-controlled Storage + DB deletion, then mount `memories_router` in `backend/app/api/v1/router.py`.
