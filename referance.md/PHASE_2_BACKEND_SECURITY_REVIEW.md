# MemoryBridge — Phase 2 Backend Foundation Security Review

**Document Date:** 26 November 2026  
**Reviewer:** Senior Security & Backend Architect  
**Scope:** Read-only security and architecture review of Phase 2 Backend Foundation (`validation.py`, `schemas/memory.py`, `memory_repository.py`, `memory_service.py`, `test_media_validation.py`, `test_memory_foundation.py`)  
**Mode:** **READ-ONLY** (No code, migrations, or database state modified)

---

## 1. Executive Verdict: **PASS WITH CONDITIONS**

The Phase 2 backend foundation is cleanly structured, enforces patient-scoped authorization at the service layer, and implements strong zero-trust media signature, Pillow, and FFprobe checks.

However, **two high-priority hardening fixes** (FFprobe demuxer/external-reference restriction and atomic `confirm_media_upload` concurrency control) and **missing negative/race-condition tests** should be addressed before exposing these services through public FastAPI endpoints in `api/v1/memories.py`.

---

## 2. Critical Issues

**None.** No unauthenticated access paths, secret leaks, or cross-patient authorization bypasses were found in the implemented Phase 2 foundation.

---

## 3. High-Priority Issues

### H-1: FFprobe Local File-Reference Risk Under `-protocol_whitelist file`
- **Location:** [backend/app/media/validation.py#L213-L234](file:///f:/Projects/MemoryBridge-main/backend/app/media/validation.py#L213-L234)
- **Evidence:** `validate_av_file_with_ffprobe` passes `"-protocol_whitelist", "file"` without pinning the allowed demuxer (`-f`) or disabling external data references (`-enable_drefs 0`), and relies on `cwd=str(file_path.parent)`.
- **Impact:** `cwd=temp_dir` does **not** confine FFprobe to `temp_dir`. While `-protocol_whitelist file` blocks network protocols (`http`, `tcp`), a crafted container (e.g., an MOV with external `alis`/`dref` atoms or a file auto-probed by a reference-capable demuxer) can instruct FFprobe to open arbitrary local files on the server via absolute or `../` paths.
- **Recommended Fix:**
  1. Pass an explicit `-f <demuxer>` derived from `detect_signature()` (e.g., `mov,mp4,m4a,3gp,3g2,mj2` for ISO BMFF, `matroska,webm` for EBML, `mp3`, `wav`, `ogg`) so FFprobe never auto-probes playlist/concat demuxers.
  2. Pass `"-enable_drefs", "0"` for MOV/MP4 probing to block external file references.
  3. On Render (Linux), run the backend/worker as an unprivileged non-root user with minimal filesystem read permissions; locally on Windows, `0600` temp file + explicit `-f` + `-enable_drefs 0` closes the demuxer vector without breaking local dev.

### H-2: Non-Atomic `confirm_media_upload` State Transition (TOCTOU Race Condition)
- **Location:** [backend/app/services/memory_service.py#L226-L309](file:///f:/Projects/MemoryBridge-main/backend/app/services/memory_service.py#L226-L309) & [backend/app/repositories/memory_repository.py#L140-L150](file:///f:/Projects/MemoryBridge-main/backend/app/repositories/memory_repository.py#L140-L150)
- **Evidence:** `confirm_media_upload` checks `media.get("upload_status") != "pending"` in Python (line 229), performs download and verification, and then calls `update_media_fields` which filters only by `(id, memory_id, patient_id)`—without checking `upload_status == "pending"` in the database `UPDATE`.
- **Impact:** Two concurrent `POST /confirm` requests for the same `media_id` can both pass the initial `pending` check, race during verification/cleanup, and overwrite each other's final state.
- **Recommended Fix:** Add a conditional update method in `MemoryRepository` (`eq("upload_status", "pending")`) so only one concurrent confirmation can commit the state transition; if 0 rows are updated, raise `409 INVALID_UPLOAD_STATE`.

---

## 4. Medium- and Low-Priority Issues

### M-1: Full Object Downloaded Into RAM Before Server-Side Size Check
- **Location:** [backend/app/services/memory_service.py#L242](file:///f:/Projects/MemoryBridge-main/backend/app/services/memory_service.py#L242) & [backend/app/media/validation.py#L313-L324](file:///f:/Projects/MemoryBridge-main/backend/app/media/validation.py#L313-L324)
- **Evidence:** `download_object(storage_bucket, storage_path)` reads the full object bytes into Python memory before `verify_media_bytes` checks `len(data) <= 52_428_800`.
- **Impact:** If a bucket size limit were ever misconfigured or bypassed, an oversized object could cause memory spikes on the FastAPI instance.
- **Recommended Fix:** Inspect object metadata size via Supabase Storage API (or stream with a hard byte cap of `MAX_ORIGINAL_BYTES + 1`) before buffering the full payload.

### M-2: Unused `_require_patient_owner` & Deferred Owner-Only Operations
- **Location:** [backend/app/services/memory_service.py#L64-L72](file:///f:/Projects/MemoryBridge-main/backend/app/services/memory_service.py#L64-L72)
- **Evidence:** `_require_patient_owner` is defined, but memory publishing, unpublishing, deletion (Storage + DB), and collection deletion are not yet implemented in `MemoryService`/`MemoryRepository` (consistent with Foundation task scope).
- **Impact:** Must be implemented and wired to `require_patient_owner` when building `api/v1/memories.py`.

### L-1: Silent Exception Swallowing in `_safe_delete_storage`
- **Location:** [backend/app/services/memory_service.py#L391-L395](file:///f:/Projects/MemoryBridge-main/backend/app/services/memory_service.py#L391-L395)
- **Evidence:** `except Exception: pass` discards storage deletion failures during failed-upload cleanup.
- **Impact:** Failed cleanups leave orphaned objects in Supabase Storage with no operational log trace.
- **Recommended Fix:** Log a sanitized warning via Python `logging` (without secrets or user PII) when `delete_object` fails.

### L-2: Signed Upload URL Expiry Control
- **Location:** [backend/app/repositories/memory_repository.py#L211-L215](file:///f:/Projects/MemoryBridge-main/backend/app/repositories/memory_repository.py#L211-L215)
- **Evidence:** `create_signed_upload_url(path)` relies on Supabase's default upload-token TTL (typically 2 hours in `storage-api`), whereas `create_signed_read_url` accepts `expires_in=900`.
- **Impact:** Minor—2-hour upload tokens are scoped to a single brand-new `media_id` path with `upsert=false`, so overwrites are not possible, but abandoned pending sweeps (>1 hour) should account for token lifetime.

---

## 5. Architecture & Integrity Verification Summary

- **Authorization (`MemoryService`):** All 10 public service methods enforce `_require_patient_access(user_id, patient_id)` before querying or mutating data. All repository queries filter explicitly by `patient_id` (and `memory_id` for media), mitigating `service_role` RLS bypass.
- **Storage Security:** Bucket selection is hardcoded (`memory-originals`, `memory-thumbnails`), paths use server-generated `uuid4()` `media_id`s, `/confirm` uses exclusively the DB-stored `storage_path`, and thumbnail failure does not invalidate a verified original (`memory_service.py#L286-L307`).
- **Database Alignment:** Matches `002_memories_media_and_approvals.sql` and `PHASE_2_FINAL_DATABASE_DESIGN_FINAL.md` (`pending_review` draft-only editing, explicit `thumbnail_status` per `media_type`, `alt_text`/`sort_order` metadata isolation).

---

## 6. Missing Test Coverage

*(Note: Mocked tests in `test_memory_foundation.py` do not verify live PostgreSQL RLS or live Supabase Storage.)*

1. **FFprobe Security & Error Paths:** Test that `-f <demuxer>` and `-enable_drefs 0` are passed to `subprocess.run`; test non-zero FFprobe exit code and malformed JSON output.
2. **Unauthorized & Revoked Access:** Test `revoked` access status in `InMemoryAccessRepo` and missing/unauthenticated user IDs.
3. **Missing / Failed Storage IO:** Test `download_object` raising an error during `confirm_media_upload` (verifying `upload_status = 'failed'` is persisted) and `delete_object` failing during cleanup.
4. **Invalid State Transitions:** Test `create_upload_intent` on an `approved` memory (`409 MEMORY_NOT_EDITABLE`) and calling `confirm_media_upload` twice on an already `'uploaded'` or `'failed'` row (`409 INVALID_UPLOAD_STATE`).
5. **Concurrent Confirmation Race:** Test two concurrent `confirm_media_upload` calls where the second fails cleanly with `409`.

---

## 7. Readiness Assessment

**Ready for API endpoint implementation (`api/v1/memories.py`) with conditions:**  
Apply fixes **H-1** (explicit `-f` demuxer + `-enable_drefs 0` in `validation.py`) and **H-2** (conditional `upload_status = 'pending'` update in `MemoryRepository`) before or alongside wiring `memories.py`, and add the missing unit tests listed in Section 6.
